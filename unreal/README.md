# Neon Acre Unreal port

The first module implements the crop bed lifecycle for the Homestead and Orchard. Copy the NeonAcreFarm folder into the Unreal project's Plugins directory and enable the plugin in a C++ project.

Add the Neon Crop Bed component to a replicated farm bed actor. Enable Orchard on beds that grow trees. Call Till, Plant, Water and Harvest on the server. Listen for On Bed Changed to update the bed visuals and use Is Ripe to check readiness against the synchronized game clock.

Put client interactions on the owning player controller or pawn. On the server, resolve the target and validate player reach, equipped tool and inventory before calling the bed component. Debit seeds and watering can charges after a successful action, and credit the units returned by Harvest. The server supplies the sprinkler and enriched-soil flags from authoritative upgrade state.

The next milestone is one replicated first-person farm map with a bed, well, six-charge watering can, seeds, and a two-client Play In Editor smoke test. Controls, visuals, inventory, persistence and the existing browser build wheel are outside this initial component.
