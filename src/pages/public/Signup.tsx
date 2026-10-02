import { Link } from "@/lib/router-compat";
import { SignupForm } from "./SignupForm";

export default function Signup() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl">Create your account</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">Already have one? <Link to="/login">Log in</Link></p>
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"><SignupForm /></div>
    </div>
  );
}
