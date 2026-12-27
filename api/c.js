import { listOf, load, rootOf } from './_cards.js';

/** The page behind a short link: the site itself, with a title and a picture for apps that show a preview. */
export async function GET(request) {
  const url = new URL(request.url);
  const page = await (await fetch(new URL('/index.html', url))).text();
  const packed = await load(url.searchParams.get('id') ?? url.pathname.split('/').at(-1), url);
  const list = packed && (await listOf(rootOf(packed), url));
  if (!list) return new Response(page, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  const title = `One of ${list.size.toLocaleString('en-US')} wallets`;
  // The card was not checked before it was stored, so the preview must not vouch for it.
  const tags = `<meta property="og:title" content="${title}"><meta property="og:description" content="${list.practice ? 'A practice card.' : `Four.meme, ${list.season}.`} A preview proves nothing. Open it, and your browser checks the proof."><meta property="og:image" content="${url.origin}/og/${list.practice ? 'practice' : list.symbol ? 'launch' : list.claim}.png"><meta name="twitter:card" content="summary_large_image">`;
  return new Response(page.replace(/<!--og-->.*<!--\/og-->/s, tags), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}
