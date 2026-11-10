import { supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/hooks";
import { Loadable } from "@/components/ui";

export function FailedSignIns() {
  const state = useAsync(async () => {
    const flag = await supabase.rpc("feature_enabled", { p_flag: "admin_failed_signins" });
    if (flag.error) throw new Error("Sign-in monitoring unavailable.");
    if (flag.data !== true) return null;
    const result = await supabase.rpc("admin_failed_signins");
    if (result.error) throw new Error("Failed sign-in records unavailable.");
    return result.data as { at: string; email: string; ip: string; reason: string }[];
  }, []);
  return (
    <section className="control-panel" aria-labelledby="failed-signins-heading">
      <h2 id="failed-signins-heading">Failed sign-ins · last 24 hours</h2>
      <Loadable state={state}>
        {(rows) =>
          rows === null ? (
            <p className="control-caption mt-3">Detailed sign-in monitoring is off.</p>
          ) : rows.length === 0 ? (
            <p className="control-caption mt-3">No failed sign-ins recorded.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    {["Time (UTC)", "Masked email", "IP hash", "Reason"].map((heading) => (
                      <th className="text-left" key={heading}>
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={`${row.at}-${index}`}>
                      <td className="whitespace-nowrap">{row.at.slice(0, 19).replace("T", " ")}</td>
                      <td>{row.email}</td>
                      <td>{row.ip}</td>
                      <td>{row.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </Loadable>
    </section>
  );
}
