"use server";

import { signIn as startSignIn } from "@/lib/auth";

export async function signIn(): Promise<void> {
  await startSignIn("keycloak", { redirectTo: "/" });
}
