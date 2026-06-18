import { LocalSandboxService } from "@/lib/sandbox/local-sandbox";

export type { SandboxService } from "@/lib/sandbox/types";
export { DockerSandboxService, E2BSandboxService, LocalSandboxService } from "@/lib/sandbox/local-sandbox";

export const sandboxService = new LocalSandboxService();
