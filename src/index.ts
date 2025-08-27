#!/usr/bin/env bun

import { ACPBridge } from "./bridge";

const bridge = new ACPBridge();
bridge.start();

process.on("SIGINT", () => {
  process.exit(0);
});

process.on("SIGTERM", () => {
  process.exit(0);
});