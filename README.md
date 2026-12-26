# Repair Lab

A 3D electronics repair workshop you play in the browser, alone or with up to five friends.

Repair 33 kinds of devices, from game controllers to desktop computers and monitors, try them out when they work, wire Arduino, ESP32, Raspberry Pi and other boards, design circuit boards and grow the business. Everything happens inside the game. It does not teach work on real mains-powered or high-voltage equipment.

## Play with friends

1. Open the game and choose **Play with friends**, then **Create a room**.
2. Send the five-letter code or the link.
3. Friends open the same page, choose **Play with friends**, then **Join with a code**.

The host's computer runs and saves the workshop, so the host keeps the game open. Players connect directly to each other. The free PeerJS service introduces them and can see their connection details. Some school, work and mobile networks block direct connections.

## Run it on your computer

```
npm install
npm run dev
```

Then open http://localhost:5199

## Put it on the web

```
npm run deploy
```

This builds the game and sends it to the `gh-pages` branch. The first time only, open the repository's **Settings, Pages**, choose the branch `gh-pages` with the folder `/ (root)` and press **Save**.

## Checks

```
npm test
```
