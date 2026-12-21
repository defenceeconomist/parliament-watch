# Parliament Watch

Parliament Watch is a static dashboard served from the Mac mini portal at
`/parliament-watch/`. The source and deployable files are in `dist/`.

The Commons uses the UK Parliament Members API and groups the 650 seats by
current party affiliation. The seat majority is the government’s occupied seats
minus all other occupied seats. The dashboard links to Parliament’s official
working majority, which accounts for members who do not normally vote.

The questions view queries the UK Parliament Written Questions API for the
Ministry of Defence (answering body 11), covering the Commons and Lords.
The committee links go directly to the relevant Parliamentary pages.

To update the bundled fallback data and copy the site to the portal, run:

```sh
node scripts/refresh-snapshot.mjs
sh scripts/publish-portal.sh
```

The publisher locates `Developer/lajh87/repos/mac-mini-portal/site` from the checkout
under `Developer/defenceeconomist/repos/`. Set
`PARLIAMENT_WATCH_PORTAL_SITE` to use a different portal checkout or a staging
directory with an `index.html`. The copy needs no Caddy restart. Browsers
query the live APIs and use the bundled snapshot if needed.

The hosted Defence Economics Observatory copies all of `dist/`, including the
dated briefing pages, into its `/parliament-watch/` directory during assembly.
The Mac portal Observatory homepage maintains its own featured briefing links.
