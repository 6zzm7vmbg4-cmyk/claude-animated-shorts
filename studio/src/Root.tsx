import React from "react";
import { Composition } from "remotion";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/bridge/Bridge";
import { MolassesShort, MOLASSES_FRAMES } from "./videos/molasses/Molasses";
import { ApolloShort, APOLLO_FRAMES } from "./videos/apollo13/Apollo";
import { RouletteIntro, ROULETTE_FRAMES } from "./videos/roulette/Roulette";
import { SlotsIntro, SLOTS_FRAMES } from "./videos/roulette/Slots";
import { Slots3DIntro, SLOTS3D_FRAMES } from "./videos/roulette/Slots3D";

// One <Composition> per short. Copy src/videos/bridge to src/videos/<name> and register it here.
export const Root: React.FC = () => (
  <>
    <Composition id="BridgeShort" component={BridgeShort} durationInFrames={BRIDGE_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="RouletteIntro" component={RouletteIntro} durationInFrames={ROULETTE_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ land: 1 }} />
    <Composition id="SlotsIntro" component={SlotsIntro} durationInFrames={SLOTS_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ land: 1 }} />
    <Composition id="Slots3DIntro" component={Slots3DIntro} durationInFrames={SLOTS3D_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="ApolloShort" component={ApolloShort} durationInFrames={APOLLO_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="MolassesShort" component={MolassesShort} durationInFrames={MOLASSES_FRAMES} fps={30} width={1080} height={1920} />
  </>
);
