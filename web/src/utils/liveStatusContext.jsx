import React, { createContext, useContext } from "react";

export const LiveStatusContext = createContext({
  liveGodMap: {}, // { [godId]: streamId }
  isGodLive: () => false,
  getLiveStreamId: () => null,
  onWatchLive: null
});

export function useLiveStatus() {
  return useContext(LiveStatusContext);
}
