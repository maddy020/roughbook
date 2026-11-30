// Workers accepts manual redirects. Credentials must stay on the requested provider.
async function fetchProvider(url, options) {
  const response = await fetch(url, {...options, redirect: "manual"});
  if (response.status >= 300 && response.status < 400) {
    response.body?.cancel().catch(() => {});
    return new Response(null, {status: 502});
  }
  return response;
}
