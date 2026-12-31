# My Personal Blog

Built with [Hugo](https://gohugo.io/) and the [Blowfish](https://blowfish.page/) theme.

## Write a post

1. Add images to `assets/images/`.
2. Create `_posts/YYYY-MM-DD-My-Post.md`. The filename sets the date and the address, `/posts/My-Post/`.

```markdown
---
title: "My post"
featureimage: /assets/images/YYYY-MM-DD-thumbnail.png
description: One or two sentences for search results.
tags:
  - python
categories: posts
---

Text, then a clickable image:

[![](/assets/images/YYYY-MM-DD-picture.png)](/assets/images/YYYY-MM-DD-picture.png)

> [!IMPORTANT]
> A highlighted note. `NOTE`, `TIP`, `WARNING` and `CAUTION` also work.
```

Without `featureimage`, the post uses the default banner. Add `draft: true` to keep a post out of the published site.
Posts dated in the future are not published until the site is next built after that date.

For line numbers, start a code block with ```` ```python {linenos=table} ````.

## Preview

`docker-compose.yml` is not in git. With it in place, run `docker compose up -d` and open <http://localhost:1313>.
The preview includes drafts and future-dated posts.

After a fresh clone, run `git submodule update --init` to fetch the theme.

## Publish

Push to `main`. GitHub Actions builds the site and publishes it; pull requests only test the build.
