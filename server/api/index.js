// Vercel serverless entry point: reuse one Mongo connection per warm instance.
import { app } from '../src/app.js';
import { connectDb } from '../src/db.js';

let ready;

export default async function handler(req, res) {
  if (!ready) {
    ready = connectDb({ allowMemory: false }).catch((error) => {
      ready = undefined;
      throw error;
    });
  }
  try {
    await ready;
  } catch (error) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Database is unavailable. Try again shortly.' }));
    return;
  }
  return app(req, res);
}
