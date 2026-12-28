/// <reference lib="webworker" />
// The build emits this function as a classic service worker. Keep all
// runtime dependencies inside its body. It stays the same from one version of
// the game to the next, which only bring another list of files: Chrome can lose
// the page that it is opening while one worker replaces another.
export function install(scope: ServiceWorkerGlobalScope) {
  /** Every file with its SHA-256, in the order to save them. The page is last. */
  type Files = Map<string, string>;
  const base = scope.registration.scope;
  const prefix = "melslot-" + base + "-";
  const storeName = prefix + "files";
  // One store holds the files of every version. An update adds only what has
  // changed, and an interrupted one goes on where it stopped. WebKit takes the
  // store for empty when no worker has kept it open.
  const store = caches.open(storeName);
  const page = new URL("index.html", base).href;
  const list = new URL("files.json", base).href;
  const roundMs = 20000;
  const pageMs = 3000;

  async function parse(response: Response): Promise<Files> {
    const files: [path: string, hash: string][] = await response.json();
    return new Map(
      files.map(([path, hash]) => [new URL(path, base).href, hash]),
    );
  }
  let newest: Files | undefined;
  // A navigation pins its own manifest before the page can request assets.
  // Cache Storage also keeps that choice across idle worker restarts.
  const clients = new Map<string, Promise<Files | undefined>>();
  const clientKey = (id: string) => list + "?client=" + encodeURIComponent(id);
  async function pinned(id: string) {
    if (!id) return undefined;
    let version = clients.get(id);
    if (!version) {
      version = (await store)
        .match(clientKey(id))
        .then((copy) => (copy ? parse(copy) : undefined));
      clients.set(id, version);
    }
    return version;
  }
  async function pin(id: string, files: Files) {
    if (!id || !files.size) return;
    clients.set(id, Promise.resolve(files));
    await (
      await store
    )
      .put(clientKey(id), new Response(JSON.stringify([...files])))
      .catch(() => {});
  }
  /** The files of the newest version that this device knows. */
  async function known() {
    const copy = newest ? undefined : await (await store).match(list);
    if (copy) newest ??= await parse(copy);
    return newest ?? new Map<string, string>();
  }
  async function copyOf(url: string, files: Files) {
    return (await store).match(url + "?" + files.get(url));
  }

  /** Gets the list of files from the server. It has to fit the page, if given. */
  async function learn(hash?: string, signal?: AbortSignal) {
    const response = await fetch(list, { cache: "no-cache", signal });
    if (!response.ok) throw Error("No list of files: " + response.status);
    const files = await parse(response.clone());
    if (hash && files.get(page) !== hash)
      throw Error("Another version is being served");
    // Keep the previous list available if an interrupted update still
    // leaves its page as the only complete offline version.
    const previous = await known();
    if (previous.has(page) && previous.get(page) !== files.get(page)) {
      await (
        await store
      )
        .put(
          list + "?page=" + previous.get(page),
          new Response(JSON.stringify([...previous])),
        )
        .catch(() => {});
    }
    newest = files;
    // A full device must not keep the player from the newest version.
    await (await store).put(list, response).catch(() => {});
    return files;
  }

  /** A copy to keep, with the hash of its content. */
  async function hashed(response: Response) {
    const data = await response.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", data);
    const hash = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    // The body is already unpacked, so its other headers no longer apply.
    const type = response.headers.get("Content-Type") ?? "";
    const copy = new Response(data, { headers: { "Content-Type": type } });
    return { copy, hash };
  }

  async function verified(response: Response, expected: string) {
    const { copy, hash } = await hashed(response);
    return hash === expected ? copy : undefined;
  }

  /** The oldest copy that any version has saved, whatever its content. */
  async function earlier(url: string) {
    for (const name of await caches.keys()) {
      if (!name.startsWith(prefix)) continue;
      const cache = await caches.open(name);
      const copy = await cache.match(url, { ignoreSearch: true });
      if (copy) return copy;
    }
    return undefined;
  }

  async function obtain(url: string, hash: string, legacy: string[]) {
    // A current-format copy already has its hash in the key. Only older
    // stores can have an unversioned match worth reading and hashing again.
    for (const name of legacy) {
      const copy = await (
        await caches.open(name)
      ).match(url, { ignoreSearch: true });
      const kept = copy && (await verified(copy, hash));
      if (kept) return kept;
    }
    // The page has just loaded many of the files. Take those from the browser's
    // own cache, unless they belong to another version.
    for (const cache of ["force-cache", "reload"] as const) {
      const response = await fetch(url, { cache, priority: "low" });
      const fresh = response.ok && (await verified(response, hash));
      if (fresh) return fresh;
    }
    throw Error("Another version is being served: " + url);
  }

  /** Once the newest version is whole and on screen, nothing needs the others. */
  async function tidy(files: Files, program: string) {
    // An older page that is still open may need more of its own files.
    const pages = await scope.clients.matchAll({ type: "window" });
    const active = new Set(pages.map(({ id }) => clientKey(id)));
    for (const id of clients.keys())
      if (!active.has(clientKey(id))) clients.delete(id);
    for (const request of await (await store).keys())
      if (request.url.startsWith(list + "?client=") && !active.has(request.url))
        await (await store).delete(request);
    if (!files.has(program) || files !== newest || pages.length > 1) return;
    for (const { id } of pages) {
      const version = await pinned(id);
      if (version && version.get(page) !== files.get(page)) return;
    }
    for (const name of await caches.keys())
      if (name.startsWith(prefix) && name !== storeName)
        await caches.delete(name);
    const keys = new Set(Array.from(files, ([url, hash]) => url + "?" + hash));
    for (const request of await (await store).keys())
      if (
        request.url !== list &&
        !active.has(request.url) &&
        !keys.has(request.url)
      )
        await (await store).delete(request);
  }

  /** Saves files for a while and counts those that are left. */
  async function save(program: string, loaded: string[], id: string) {
    const until = Date.now() + roundMs;
    // A page that registered the worker itself had no controlled navigation.
    // Establish its version before checking for an update.
    const previous = await known();
    if (previous.has(program) && !(await pinned(id))) await pin(id, previous);
    await learn().catch(() => {});
    const files = await known();
    if (!files.size) return null;
    if (files.has(program) && !(await pinned(id))) await pin(id, files);
    const kept = new Set((await (await store).keys()).map(({ url }) => url));
    // What the page has loaded costs nothing until the browser drops it.
    const legacy = (await caches.keys()).filter(
      (name) => name.startsWith(prefix) && name !== storeName,
    );
    const seen = new Set(loaded);
    const turn = (url: string) => (url === page ? 2 : seen.has(url) ? 0 : 1);
    const missing = [...files]
      .filter(([url, hash]) => !kept.has(url + "?" + hash))
      .sort(([a], [b]) => turn(a) - turn(b));
    let left = missing.length;
    for (const [url, hash] of missing) {
      if (Date.now() > until) return left;
      await (
        await store
      ).put(url + "?" + hash, await obtain(url, hash, legacy));
      left--;
    }
    await tidy(files, program);
    return left;
  }

  let saving: Promise<number | null> | undefined;
  scope.addEventListener("message", (event) => {
    // Two pages share one round.
    const id = event.source && "id" in event.source ? event.source.id : "";
    saving ??= save(event.data.program, event.data.loaded, id)
      .catch(() => null)
      .finally(() => (saving = undefined));
    const [port] = event.ports;
    event.waitUntil(saving.then((left) => port.postMessage(left)));
  });
  // By default, a new worker waits until every page of the old one is closed.
  // Loading a page again does not count, so the old one would stay for days.
  scope.addEventListener("install", (event) => {
    event.waitUntil(scope.skipWaiting());
  });
  scope.addEventListener("activate", (event) => {
    event.waitUntil(scope.clients.claim());
  });

  // Safari requests video metadata and frames in separate byte ranges.
  async function part(response: Response, range: string) {
    const match = range.match(/^bytes=(\d*)-(\d*)$/);
    if (!match) return response;
    const blob = await response.blob();
    const from = match[1]
      ? Number(match[1])
      : Math.max(0, blob.size - Number(match[2]));
    const to =
      match[1] && match[2]
        ? Math.min(Number(match[2]), blob.size - 1)
        : blob.size - 1;
    if (from > to || from >= blob.size)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": "bytes */" + blob.size },
      });
    return new Response(blob.slice(from, to + 1), {
      status: 206,
      headers: {
        "Content-Type": blob.type,
        "Accept-Ranges": "bytes",
        "Content-Length": String(to - from + 1),
        "Content-Range": "bytes " + from + "-" + to + "/" + blob.size,
      },
    });
  }
  async function respond(request: Request, url: string, id: string) {
    const range = request.headers.get("Range");
    const answer = (copy: Response) => (range ? part(copy, range) : copy);
    const version = await pinned(id);
    const files = version ?? (await known());
    const own = files.has(url);
    const copy = await (own ? copyOf(url, files) : earlier(url));
    if (copy) return answer(copy);
    // A range cannot be checked against the hash of the whole file.
    const response = await fetch(version && own && range ? url : request).catch(
      (error: unknown) => error,
    );
    if (response instanceof Response && response.ok) {
      if (!version || !own) return response;
      const fresh = await verified(response, files.get(url)!);
      if (fresh) return answer(fresh);
    }
    if (version && own) return new Response(null, { status: 503 });
    const other = await earlier(url);
    if (other) return answer(other);
    if (response instanceof Response) return response;
    throw response;
  }

  /** The page as the server has it now, after its list of files. */
  async function latest(signal?: AbortSignal) {
    const response = await fetch(page, { cache: "no-cache", signal });
    if (!response.ok) throw Error("No page: " + response.status);
    const { copy, hash } = await hashed(response);
    const current = await known();
    const files =
      hash === current.get(page) ? current : await learn(hash, signal);
    return { copy, files };
  }
  /** The newest page there is. Without a connection, that is a saved one. */
  async function open(request: Request, id: string) {
    const current = await known();
    const own = await copyOf(page, current);
    const copy = own ?? (await earlier(page));
    try {
      const latestPage = await latest(copy && AbortSignal.timeout(pageMs));
      await pin(id, latestPage.files);
      return latestPage.copy;
    } catch {
      if (!copy) return fetch(request);
      if (own) await pin(id, current);
      else if (id) {
        const { hash } = await hashed(copy.clone());
        const previous = await (await store).match(list + "?page=" + hash);
        if (previous) await pin(id, await parse(previous));
      }
      return copy;
    }
  }
  scope.addEventListener("fetch", (event) => {
    if (event.request.method !== "GET") return;
    const url = new URL(event.request.url);
    if (event.request.mode === "navigate") url.search = "";
    if (!url.href.startsWith(base)) return;
    event.respondWith(
      url.href === base || url.href === page
        ? open(event.request, event.resultingClientId)
        : respond(event.request, url.href, event.clientId),
    );
  });
}
