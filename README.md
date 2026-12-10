# Neon Acre

A first-person cooperative farm prototype. Run `npm ci` and `npm start` with Node.js 22 or later. The server listens on port 3000 by default. Set `PORT` to change it.

Open the game in a desktop browser with WebGL. Use **Crew room** to enter the same code on each client. Each code has its own shared farm, inventory, credits, contracts and market. All players must be able to reach the same server. The Cloud preview has owner-only access.

Equip the Multi-tool, watering can, or crop seeds with 1–6, the mouse wheel over the farm view, or the clickable hotbar. Use WASD to move and the mouse or arrow keys to look. Approach and target a bed, then left click to plant with seeds, water with the can, or harvest with the Multi-tool. The crew starts with empty beds, ten wheat seeds, and 25 credits. Use the Multi-tool to till before planting. Left-click an insect or tap Space to slash. Swing again quickly to slash back across the screen. The first sale bonus helps fund a sprinkler from the trailer. Press B to open the build wheel and see how many kits are available. Select a sprinkler or grow bot, aim at a grow bed, and left click to install it. Equip a seed to select the crop for a grow bot. Contracts race an NPC farm, and the market supports spot trades and one-tick cash-settled long positions.

Rooms and connected players are stored in memory. Restarting the server clears progress. Inactive rooms expire after an hour.

The well refills your personal watering can. Each watering uses one of its six starting charges. Aim at the trailer counter and press E to buy seed packs, watering-can upgrades, grow bot kits, or enriched soil. Crew credits, seeds, and farm upgrades are shared. Grow bots use crew seeds and have their own water supply.

Press Tab from the farm view to open Operations. Press P to open Settings in either display mode, with separate windowed and fullscreen mouse sensitivity. Use Resume to return to mouse look.

The farm starts with eight grow beds. Select Grow bed in the build wheel, aim at open farmland, and left click when the hologram is green. New beds cost 65 credits, up to 32 beds at the Homestead. Select Move grow bed, click an existing bed, then aim and click to move it with its crop and upgrades. Leave roads and walking space clear.

Hire one farmhand for the crew at the trailer for 500 credits. Each farmhand workday lasts five real minutes. The first day is included and subsequent days cost 15 credits. The farmhand pauses if the crew can't cover wages and resumes when paid. He uses the first available crew seed type and a separate six-charge can. His priorities are harvesting, planting, tilling, watering, then refilling at the well. Operations shows his current task, can level, and next wage.

Start with `NEON_DEV_TOOLS=1 npm start` to enable the Settings control for setting the current crew's shared credits. Leave that environment variable unset for a standard play session.

Follow the farm's center road north to Neon City or south to Sunridge Orchard. Walk through the destination sign to travel. Walk through the Homestead sign at either entrance to return. Crew members can explore different areas while sharing farm progress.

In Neon City, face the Exchange entrance and press E. Buy and sell crop shares in lots of 100, 1,000, or 10,000, or trade fully collateralized long and short futures. Futures automatically cash-settle at the third quote update after opening and can be closed early. Exchange trades use the crew balance, with separate holdings from harvested crops.

Sunridge Orchard has its own trailer, well, seed stock, grow beds and farmhand. The orchard hotbar carries apple, orange, pear and fig seeds. Fruit trees remain planted and start regrowing immediately after harvest. Sprinklers and grow bots water each new batch automatically. Sell fruit from Operations while at the orchard. Both properties use the same crew credits. Tilling, planting and watering show short effects at the bed for nearby players.

Supply trailers sell a crew shotgun for 120 credits and six-shell packs for 24 credits. Equip it in slot 7 and left-click while aiming at a giant insect. Raids target planted beds periodically while crew members are at that farm. Orchard trees survive a raid and can grow fruit again.

Growth times use the in-game clock. Watered wheat takes 5 hours, carrots 7, tomatoes 9 and cotton 12. Orchard crops take 10 to 16 watered hours. All plants grow when dry at half speed. Watering halves the remaining time without resetting progress.

The trailer's Defense tab also sells electric fences for 85 credits and pesticide cannons for 240 credits. Select a defense in the build wheel, aim at open farmland, and left click when the hologram shows a valid spot. Press R to rotate a fence section and right-click to cancel. Fences slow insects passing near them. Cannons repel insects within 4.8 meters and recharge in seven seconds.

With developer tools enabled, Settings also has **Start insect raid**. It starts the normal raid sequence at the current farm immediately and can target empty beds for defense testing.
