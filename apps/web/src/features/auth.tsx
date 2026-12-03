"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { send } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { useSiteStatus } from "@/components/site-availability";
export const authPages = [
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "verify",
] as const;
export type AuthPage = (typeof authPages)[number];
const copy = {
  login: ["Log in", "Open your CodeArena account.", "Log in"],
  register: [
    "Create your account",
    "Save your progress and join the arena.",
    "Create account",
  ],
  "forgot-password": [
    "Recover your password",
    "We’ll send a reset link if the address has an account.",
    "Send reset link",
  ],
  "reset-password": [
    "Set a new password",
    "Choose a new password for your account.",
    "Reset password",
  ],
  verify: [
    "Verify your email",
    "Confirm your email address to activate your account.",
    "Verify email",
  ],
};
const schema = z.object({
  username: z.string(),
  email: z.string(),
  password: z.string(),
});
type Fields = z.infer<typeof schema>;
export function AuthScreen({ mode }: { mode: AuthPage }) {
  const client = useQueryClient();
  const siteStatus = useSiteStatus();
  const router = useRouter();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Fields>({
    resolver: zodResolver(schema),
    defaultValues: { username: "", email: "", password: "" },
  });
  const [title, lead, action] = copy[mode];
  const email =
    mode === "login" || mode === "register" || mode === "forgot-password";
  const password =
    mode === "login" || mode === "register" || mode === "reset-password";
  const token = () =>
    new URLSearchParams(location.hash.slice(1)).get("token") ?? "";
  async function submit(data: Fields) {
    setError("");
    setNotice("");
    try {
      if (mode === "verify") {
        await send("/auth/verify", { token: token() });
        setNotice("Email verified. You can log in.");
        return;
      }
      if (mode === "forgot-password") {
        await send("/auth/forgot", { email: data.email });
        setNotice("If your account exists, a reset link has been sent.");
        return;
      }
      if (mode === "reset-password") {
        await send("/auth/reset", { token: token(), password: data.password });
        setNotice("Password reset. You can log in.");
        return;
      }
      if (mode === "register") {
        const response = await send<{ verificationRequired: boolean }>(
          "/auth/register",
          data,
        );
        if (response.verificationRequired) {
          setNotice("Check your email for the verification link.");
          return;
        }
      } else
        await send("/auth/login", {
          email: data.email,
          password: data.password,
        });
      await client.invalidateQueries({ queryKey: ["me"] });
      router.replace("/dashboard");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (siteStatus.data?.accountsEnabled === false) {
    return (
      <main id="main" className="shell page">
        <div className="panel form-card">
          <h1>Accounts are offline</h1>
          <p className="page-lead">You can still browse problems and try the sample demo.</p>
          <Link className="button primary" href="/problems">Browse problems</Link>
        </div>
      </main>
    );
  }
  return (
    <main id="main" className="shell page">
      <div className="panel form-card">
        <div className="eyebrow">
          <LockKeyhole size={16} /> CODEARENA ACCOUNT
        </div>
        <h1>{title}</h1>
        <p className="page-lead">{lead}</p>
        <form className="form-stack" onSubmit={handleSubmit(submit)}>
          {mode === "register" && (
            <label className="form-label">
              Username
              <input
                className="field"
                {...register("username")}
                autoComplete="username"
                required
                minLength={3}
                maxLength={24}
                pattern="[A-Za-z0-9_]+"
              />
            </label>
          )}
          {email && (
            <label className="form-label">
              Email
              <input
                className="field"
                {...register("email")}
                type="email"
                autoComplete="email"
                maxLength={254}
                required
              />
            </label>
          )}
          {password && (
            <label className="form-label">
              Password
              <input
                className="field"
                {...register("password")}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                type="password"
                minLength={mode === "login" ? 1 : 10}
                maxLength={72}
                required
              />
            </label>
          )}
          <Button className="primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Working…" : action}
          </Button>
          {error && (
            <p className="error-box" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="success" role="status">
              {notice}
            </p>
          )}
        </form>
        {mode === "login" ? (
          <p className="cluster">
            <Link className="text-link" href="/forgot-password">
              Forgot password
            </Link>
            <Link className="text-link" href="/register">
              Create an account
            </Link>
          </p>
        ) : (
          <Link className="text-link" href="/login">
            Go to login
          </Link>
        )}
      </div>
    </main>
  );
}
