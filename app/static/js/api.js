// fetch 封装：统一 JSON 处理与错误提示
window.api = (function () {
  async function request(method, url, body) {
    const opts = { method, headers: {} };
    if (body instanceof FormData) {
      opts.body = body;
    } else if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const resp = await fetch(url, opts);
    if (!resp.ok) {
      let msg = `请求失败 (${resp.status})`;
      try {
        const data = await resp.json();
        if (data.error) msg = data.error;
      } catch (_) { /* 非 JSON 响应 */ }
      toast.error(msg);
      throw new Error(msg);
    }
    if (resp.status === 204) return null;
    return resp.json();
  }

  return {
    get: (url) => request("GET", url),
    post: (url, body) => request("POST", url, body),
    patch: (url, body) => request("PATCH", url, body),
    put: (url, body) => request("PUT", url, body),
    del: (url) => request("DELETE", url),
  };
})();
