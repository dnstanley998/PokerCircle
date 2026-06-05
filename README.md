# Poker LAN

This is a Node.js + Express + Socket.io poker game project.

## Deploying for public testing

### Render
1. Push this repo to GitHub.
2. Create a free Render account.
3. Add a new **Web Service** and connect your GitHub repo.
4. Use the project root and choose Node.
5. Render will use `npm install` and `npm start`.
6. The app will be available at a public `*.onrender.com` URL.

### Railway
1. Push this repo to GitHub.
2. Create a free Railway account.
3. Create a new project from GitHub and select this repo.
4. Railway automatically installs dependencies and runs `npm start`.

### Fly.io
1. Push this repo to GitHub.
2. Install the Fly CLI and log in.
3. Run `fly launch` in this repo.
4. Use `npm start` as the start command.

## Notes

- The server listens on `process.env.PORT || 3000`, so hosting platforms can assign the port automatically.
- If you want a free custom domain, you can use Freenom for `.tk` / `.ml` / `.ga` / `.cf` / `.gq` domains.
- For public testing, share the generated service URL from Render, Railway, or Fly.
