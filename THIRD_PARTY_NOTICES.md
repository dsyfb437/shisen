# Third-party notices

Shisen's generator and the example content are released under the [MIT License](LICENSE).

## Quartz

Shisen builds sites using [Quartz v5.5.0](https://github.com/jackyzha0/quartz/tree/v5.5.0) by jackyzha0 and the Quartz contributors. The [upstream MIT license](docs/Quartz-LICENSE.txt) accompanies this distribution. Shisen provides its own page frame, catalogue, style sheet, site scripts and build adapter. The Quartz source archive and dependencies are installed in a separate cache at first build. The version, download address and expected SHA-256 digest are recorded in [engine.mjs](src/quartz/engine.mjs).

Before installation, Shisen replaces the top-level minimatch 11.0.9 entry in the extracted lockfile with [11.0.10](https://www.npmjs.com/package/minimatch/v/11.0.10) for [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w). The replacement tarball URL and SHA-512 integrity value are pinned in the adapter. The upstream source archive is unchanged.

Quartz uses plugins from the [Quartz Community](https://github.com/quartz-community) and other projects, including Preact, Shiki and MathJax. See its [locked dependency list](https://github.com/jackyzha0/quartz/blob/v5.5.0/package-lock.json) and the license files of the installed packages. Review the assets and dependencies used in your own site if redistributing generated output.

## Design and examples

Wikipedia's article layout and navigation informed this project. Shisen is an independent project. Its book mark and the example link diagram are included as SVG source. The example articles link to external references. Their linked pages are maintained by their respective authors.
