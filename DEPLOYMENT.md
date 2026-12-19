# Deploy Neon Acre
This is a Node.js application. GitHub stores the source. Render runs the game server.

## Upload the source
Extract the ZIP first. Preserve its folders when adding it to the repository.
GitHub Desktop can copy and commit the extracted files into your local checkout.
The repository root must contain package.json, server.mjs, render.yaml and public/.
Verify public/index.html, public/icons/hoe.png and public/audio/background.mp3 exist on GitHub.

## Deploy on Render
Create a Blueprint from LastingSolace/Farmers-Market on Render.
Review the proposed service and disk costs before approving deployment.
render.yaml uses a paid Starter service and a 1 GB persistent disk to preserve saves.
Use the resulting onrender.com URL to play and share with testers.
Developer tools are disabled by default.
