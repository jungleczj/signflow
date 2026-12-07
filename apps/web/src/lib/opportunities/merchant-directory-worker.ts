import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type { MerchantPlace, MerchantSite } from "./merchant-contact-types";

export type DirectoryReply = {
  state: "PENDING" | "READY" | "FAILED";
  results: {
    opportunityId: string;
    places: {
      provider: string;
      recordId: string;
      contactState: string;
      place: MerchantPlace;
    }[];
  }[];
  sources?: { provider: string; state: string }[];
};
type Awaiter = {
  resolve: (reply: DirectoryReply) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

class DirectoryWorker {
  private child: ChildProcessWithoutNullStreams | null = null;
  private awaiting = new Map<string, Awaiter>();
  private buffer = "";
  private start() {
    if (this.child) return;
    const executable = process.env.SIGNFLOW_CONTACT_PYTHON;
    const extension = process.env.SIGNFLOW_CONTACT_EXTENSION_DIR;
    const script = [
      resolve(process.cwd(), "scripts/contacts/directory_worker.py"),
      resolve(process.cwd(), "../../scripts/contacts/directory_worker.py"),
    ].find(existsSync);
    if (!executable || !extension || !script)
      throw new Error("MERCHANT_DIRECTORY_NOT_CONFIGURED");
    const child = spawn(executable, ["-u", script], {
      stdio: ["pipe", "pipe", "pipe"],
      env: process.env,
    });
    this.child = child;
    child.unref();
    const fail = () => {
      if (this.child !== child) return;
      this.child = null;
      this.buffer = "";
      for (const job of this.awaiting.values()) {
        clearTimeout(job.timer);
        job.reject(new Error("MERCHANT_DIRECTORY_WORKER_UNAVAILABLE"));
      }
      this.awaiting.clear();
    };
    child.on("error", fail);
    child.on("exit", fail);
    child.stderr.on("data", () => {}); // Never log source responses, contacts or Python tracebacks.
    child.stdout.on("data", (data: Buffer) => {
      this.buffer += data.toString("utf8");
      if (this.buffer.length > 8_388_608) {
        child.kill();
        fail();
        return;
      }
      for (
        let at = this.buffer.indexOf("\n");
        at >= 0;
        at = this.buffer.indexOf("\n")
      ) {
        const line = this.buffer.slice(0, at);
        this.buffer = this.buffer.slice(at + 1);
        try {
          const reply = JSON.parse(line) as DirectoryReply & { id?: string };
          const job = reply.id ? this.awaiting.get(reply.id) : undefined;
          if (!job || !reply.id) continue;
          clearTimeout(job.timer);
          this.awaiting.delete(reply.id);
          if (
            !["PENDING", "READY", "FAILED"].includes(reply.state) ||
            !Array.isArray(reply.results)
          )
            job.reject(new Error("MERCHANT_DIRECTORY_RESPONSE_INVALID"));
          else job.resolve(reply);
        } catch {
          child.kill();
          fail();
        }
      }
    });
    process.once("exit", () => child.kill());
  }

  async call(
    op: "warm" | "status" | "lookup",
    sites?: readonly MerchantSite[],
    recordIds?: readonly string[],
  ): Promise<DirectoryReply> {
    this.start();
    const id = randomUUID();
    return new Promise((resolveReply, reject) => {
      const timer = setTimeout(() => {
        this.awaiting.delete(id);
        reject(new Error("MERCHANT_DIRECTORY_PROTOCOL_TIMEOUT"));
      }, 10_000);
      timer.unref?.();
      this.awaiting.set(id, { resolve: resolveReply, reject, timer });
      this.child!.stdin.write(
        JSON.stringify({
          id,
          op,
          ...(sites ? { sites } : {}),
          ...(recordIds ? { recordIds } : {}),
        }) + "\n",
        (error) => {
          if (error) {
            clearTimeout(timer);
            this.awaiting.delete(id);
            reject(new Error("MERCHANT_DIRECTORY_WORKER_UNAVAILABLE"));
          }
        },
      );
    });
  }
}

const globalWorker = globalThis as typeof globalThis & {
  signflowDirectoryWorker?: DirectoryWorker;
};
export const merchantDirectoryWorker = (globalWorker.signflowDirectoryWorker ??=
  new DirectoryWorker());
