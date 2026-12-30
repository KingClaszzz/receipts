import { idOf, listOf, load, ready, rootOf, save } from './_cards.js';

/** Store a sealed card and answer with its number. Only cards for a list this site publishes are kept. */
export async function POST(request) {
  if (!ready()) return new Response('No store', { status: 503 });
  const packed = await request.text();
  const root = rootOf(packed);
  const list = root && (await listOf(root, request.url));
  if (!list || list.replaced) return new Response('Not a card for a published list', { status: 400 });
  const id = idOf(packed);
  if (!(await save(id, packed))) return new Response('Another card has this number', { status: 409 });
  return new Response(id, { status: 201 });
}

export async function GET(request) {
  const packed = await load(new URL(request.url).searchParams.get('id'), request.url);
  return packed ? new Response(packed, { headers: { 'cache-control': 'public, max-age=31536000, immutable' } }) : new Response('No such card', { status: 404 });
}
