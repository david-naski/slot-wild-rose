/**
 * Connector — this game's engine connection. The transport, the round history
 * and the replay queue live in @naskistudios/slot-kit; here the game only names itself
 * and its response shapes.
 *
 * wild-rose is not on the deployed engine yet: served from localhost the
 * client talks to a local engine (`cd C:\Projects\engine && npm run dev`,
 * http://localhost:3000). `?engine=<url>` overrides.
 */
import { Connector as KitConnector, LOCAL_ENGINE_URL } from "@naskistudios/slot-kit";
import type { InitResponse, SpinResponse } from "./types";
import { guestPlayerId } from "./player";

const DEFAULT_GAME_ID = "wild-rose";

export class Connector extends KitConnector<InitResponse, SpinResponse> {
  constructor() {
    super({ gameId: DEFAULT_GAME_ID, playerId: guestPlayerId(), localUrl: LOCAL_ENGINE_URL });
  }
}
