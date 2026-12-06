"use client";
import { useSyncExternalStore } from "react";
import { subscribe, snapshot } from "./store";
export const useManagement = () =>
  useSyncExternalStore(subscribe, snapshot, snapshot);
