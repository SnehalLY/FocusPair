import { describe,expect,it } from "vitest";
import { calculateRemaining } from "./focus-time";
import type { FocusSession } from "./types";

const base:FocusSession={id:"1",circle_id:"c",owner_id:"u",label:"Study",duration_seconds:1500,started_at:"2026-12-12T10:00:00.000Z",paused_at:null,remaining_seconds:null,status:"running",updated_at:"2026-12-12T10:00:00.000Z"};
describe("calculateRemaining",()=>{it("reconstructs a running timer from its timestamp",()=>{expect(calculateRemaining(base,new Date("2026-12-12T10:05:00.000Z").getTime())).toBe(1200)});it("uses stored remaining time while paused",()=>{expect(calculateRemaining({...base,status:"paused",remaining_seconds:700})).toBe(700)});it("never returns a negative countdown",()=>{expect(calculateRemaining(base,new Date("2026-12-12T11:00:00.000Z").getTime())).toBe(0)})});
