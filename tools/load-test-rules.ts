export function validateLoadAccounts(accounts: { email: string; password: string; org_id: string; synthetic_generator: string }[]) {
  if (accounts.length !== 20 || new Set(accounts.map(a => a.email.toLowerCase())).size !== 20
      || new Set(accounts.map(a => a.org_id)).size !== 20
      || accounts.some(a => !a.password || !/^[a-f\d-]{36}$/i.test(a.org_id)
        || a.synthetic_generator !== "tools/generate_synthetic_data.py"))
    throw new Error("BLOCKED: exactly 20 distinct generated synthetic practice owners required");
}

export async function submitTwenty<T, R>(actors: T[], submit: (actor: T, index: number) => Promise<R>) {
  if (actors.length !== 20) throw new Error("Exactly 20 submissions required");
  return Promise.all(actors.map(submit));
}