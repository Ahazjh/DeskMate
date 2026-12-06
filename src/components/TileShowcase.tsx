import { CountdownIsland } from "../features/countdown/CountdownIsland";
import { NotePad } from "./NotePad";

interface TileShowcaseProps {
  noteId?: string;
}

const COUNTDOWN_PREFIX = "countdown:";

export function TileShowcase({ noteId }: TileShowcaseProps) {
  if (noteId?.startsWith(COUNTDOWN_PREFIX)) {
    return <CountdownIsland />;
  }
  return <NotePad initialNoteId={noteId} initialSurfaceMode="tile" />;
}
