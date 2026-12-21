import { afterEach, describe, expect, it, vi } from "vitest";
import { uploadProjectAssetWithResult } from "./mockup-client";
import { createProjectArtifactEvents } from "./project-artifacts-events";

const upload = () =>
  uploadProjectAssetWithResult({
    projectId: "41",
    signId: "12",
    photoVersionId: "72",
    kind: "ARTWORK",
    file: new File(["<svg></svg>"], "logo.svg", { type: "image/svg+xml" }),
  });

afterEach(() => vi.unstubAllGlobals());

describe("committed uploads invalidate authorized project projections", () => {
  it("notifies matching project subscribers once after a validated response", async () => {
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    vi.stubGlobal("BroadcastChannel", undefined);
    const events = createProjectArtifactEvents(target);
    const reload = vi.fn();
    const otherProject = vi.fn();
    const stop = events.subscribe("41", reload);
    const stopOther = events.subscribe("42", otherProject);
    let release!: (response: Response) => void;
    vi.stubGlobal(
      "fetch",
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    const pending = upload();
    expect(reload).not.toHaveBeenCalled();
    release(Response.json({ assetVersionId: "95" }, { status: 201 }));
    await expect(pending).resolves.toMatchObject({ assetVersionId: "95" });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(otherProject).not.toHaveBeenCalled();
    stop();
    stopOther();
  });

  it.each([
    new Response("denied", { status: 403 }),
    Response.json({ assetVersionId: "" }),
    Response.json({ assetVersionId: "not-a-version" }),
    Response.json({ assetVersionId: "0" }),
  ])(
    "does not invalidate on failure or an invalid committed version",
    async (response) => {
      const target = new EventTarget();
      vi.stubGlobal("window", target);
      vi.stubGlobal("BroadcastChannel", undefined);
      const reload = vi.fn();
      const stop = createProjectArtifactEvents(target).subscribe("41", reload);
      vi.stubGlobal("fetch", async () => response);
      await expect(upload()).rejects.toThrow();
      expect(reload).not.toHaveBeenCalled();
      stop();
    },
  );

  it("delivers the commit hint even if a subsequent authorized projection reload fails", async () => {
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    vi.stubGlobal("BroadcastChannel", undefined);
    const failures: string[] = [];
    const reload = vi.fn(() => {
      void Promise.reject(new Error("workspace unavailable")).catch(
        (error: Error) => {
          failures.push(error.message);
        },
      );
    });
    const stop = createProjectArtifactEvents(target).subscribe("41", reload);
    vi.stubGlobal("fetch", async () =>
      Response.json({ assetVersionId: "95", replayed: true }, { status: 200 }),
    );
    await expect(upload()).resolves.toMatchObject({ assetVersionId: "95" });
    expect(reload).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(failures).toEqual(["workspace unavailable"]);
    stop();
  });
});
