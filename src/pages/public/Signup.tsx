import { Link } from "@/lib/router-compat";
import { SignupForm } from "./SignupForm";

export default function Signup() {
  return (
    <div className="auth-page">
      <h1 className="text-2xl">Create your account</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">
        Already have one? <Link to="/login" className="underline">Log in</Link>
      </p>
      <div className="space-y-4">
        <SignupForm />
      </div>
    </div>
  );
}
