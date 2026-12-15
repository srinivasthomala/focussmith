// Blog posts are Markdown files in web/content/blog. The file name is the URL
// (how-to-block-websites-on-chrome.md -> /blog/how-to-block-websites-on-chrome).
//
// Each file starts with a small header:
//   ---
//   title: How to block websites on Chrome
//   description: One or two sentences for Google and link previews.
//   date: 2026-12-16
//   updated: 2026-12-20        (optional)
//   image: /blog/how-to-block-websites-on-chrome.png   (cover picture, required
//          to publish; make one with scripts/blog_cover.py)
//   imageAlt: What the picture shows, in one sentence.
//   draft: true                (optional: only shown when running locally)
//   ---

import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

const DIR = path.join(process.cwd(), 'content', 'blog');
const SHOW_DRAFTS = process.env.NODE_ENV !== 'production';

export const AUTHOR = 'Srinivas Thomala';

export interface PostMeta {
  slug: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  updated?: string;
  draft: boolean;
  readingMinutes: number;
  image?: string; // path under web/public, e.g. /blog/<slug>.png
  imageAlt: string;
}

export interface Post extends PostMeta {
  html: string;
}

function parse(file: string): { meta: Record<string, string>; body: string } {
  const raw = fs.readFileSync(path.join(DIR, file), 'utf8').replace(/^\uFEFF/, '');
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!match) throw new Error(`${file}: missing the --- header`);
  const meta: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  }
  return { meta, body: match[2] };
}

function toMeta(file: string, meta: Record<string, string>, body: string): PostMeta {
  const slug = file.replace(/\.md$/, '');
  for (const key of ['title', 'description', 'date']) {
    if (!meta[key]) throw new Error(`${file}: "${key}" is missing from the header`);
  }
  const words = body.split(/\s+/).filter(Boolean).length;
  const draft = meta.draft === 'true';
  const image = meta.image || undefined;
  if (image) {
    if (!image.startsWith('/') || !fs.existsSync(path.join(process.cwd(), 'public', image))) {
      throw new Error(`${file}: image ${image} not found in web/public`);
    }
  } else if (!draft) {
    // Every published post has at least one picture: its cover.
    throw new Error(`${file}: add an "image:" cover before publishing (scripts/blog_cover.py makes one)`);
  }
  return {
    slug,
    title: meta.title,
    description: meta.description,
    date: meta.date,
    updated: meta.updated || undefined,
    draft,
    readingMinutes: Math.max(1, Math.round(words / 220)),
    image,
    imageAlt: meta.imageAlt || meta.title,
  };
}

function files(): string[] {
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter((f) => f.endsWith('.md'));
}

/** Published posts, newest first (drafts too when running locally). */
export function getPosts(): PostMeta[] {
  return files()
    .map((f) => {
      const { meta, body } = parse(f);
      return toMeta(f, meta, body);
    })
    .filter((p) => SHOW_DRAFTS || !p.draft)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function getPost(slug: string): Post | null {
  const file = `${slug}.md`;
  if (!/^[a-z0-9-]+$/.test(slug) || !files().includes(file)) return null;
  const { meta, body } = parse(file);
  const post = toMeta(file, meta, body);
  if (post.draft && !SHOW_DRAFTS) return null;
  return { ...post, html: marked.parse(body, { async: false }) as string };
}

export function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
