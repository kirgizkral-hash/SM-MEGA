import { load, json } from '../../lib/data.js';

export async function onRequestGet({ env }) {
  return json((await load(env.DB)).data);
}
