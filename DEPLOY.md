# Publish Dyno Lab on GitHub Pages

1. Create a **public** repository on [GitHub](https://github.com/new) named `dyno-lab`.
2. If you have permission to redistribute the supplied game databases, extract the archive and use **GitHub Desktop or the Git command line** to commit the contents (including `databases/`). The LZC is 61.5 MiB, beyond GitHub’s 25 MiB browser upload limit but below the regular Git 100 MiB per-file limit. Do not use Git LFS for these two Pages-served files. The repository root should contain `index.html`, `README.md`, `LICENSE`, `DEPLOY.md`, `.nojekyll`, `.gitignore`, `databases/` and `src/`. Commit to the `main` branch.

   If using Git in the extracted directory for a newly created empty repo:

   ```sh
   git init
   git add .
   git commit -m "Publish Dyno Lab"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/dyno-lab.git
   git push -u origin main
   ```

   If you do not have permission to publish the database files, use the code-only export with manual file import instead.
3. In the repository's **Settings → Pages**, choose **Deploy from a branch** as the source. Select `main` and `/(root)`, then save.
4. Wait for the Pages deployment to finish; the Pages settings will show your site's URL. For a project named `dyno-lab` on a personal account, it will normally be `https://YOUR-USERNAME.github.io/dyno-lab/`.
5. Open the page, verify that Dyno Lab appears, click **Load modded LZC** to test hosted database loading, and share the link. Anyone can use the editor in a browser without installing anything.

For updates, replace the root `index.html` with a new release, update the matching `src/` files as needed, and commit to the same branch. The site will redeploy. Do not upload any save backups or personal data. Publish only game data you are authorized to distribute.

Official guide: [Configuring a publishing source for GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
