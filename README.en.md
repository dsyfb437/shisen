# Shisen

A Markdown-powered static wiki inspired by Wikipedia, built on [Quartz](https://github.com/jackyzha0/quartz/tree/v5.5.0). [中文说明](README.md)

A topic page doubles as an article and a reading guide. Its second-level headings group the articles on the home page. Links appear in order of first mention. An article can belong to several topics, each with its own navigation box.

For a handbook, create a volume with ordered chapters. Link an unwritten section to an empty Markdown file. Search takes the reader to that line in the volume until the article exists. Empty files are excluded from article counts and random reading.

![The example wiki with a topic and two handbooks](docs/images/home.jpg)

## Run the example

The current interface and included handbook are in Simplified Chinese. Use Node.js 24, npm 10.9.2 or newer, curl and tar. From the source directory run

```sh
npm ci
npm run dev
```

The first build downloads the pinned Quartz archive, checks its SHA-256 digest, and installs the dependencies from its [patched lockfile](THIRD_PARTY_NOTICES.md) into a separate cache. Open [the example](http://127.0.0.1:8787/) and search for `Hypertext`. Edit a file in `example/notes/` and refresh after the build completes.

## Start your own wiki

```sh
node bin/shisen.mjs init ../my-wiki --empty
node bin/shisen.mjs dev ../my-wiki --port 8788
```

Edit `shisen.config.ts` to rename your site. Add `notes/Bookmarks.md` with a first-level heading and some text. Articles without a topic are automatically listed on the home page. Omit `--empty` when initializing a new directory to copy the full example.

Link from `index.md` to a page with the frontmatter `tags: [专题]` for a topic or `tags: [分册]` for a volume. Use relative Markdown links with the `.md` extension. See [the example topic](example/notes/超文本与写作.md) and [a volume](example/notes/编写与编排.md).

```sh
node bin/shisen.mjs check ../my-wiki
node bin/shisen.mjs build ../my-wiki --base /books/
```

Set `url` in the configuration to your public HTTPS URL. Deploy only the contents of `dist/` to a static host serving clean URLs. Only run trusted sites. The configuration runs as code, and every nonempty article and its linked attachments can become public.

[Configuration](docs/configuration.md) · [Deployment](docs/deployment.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
