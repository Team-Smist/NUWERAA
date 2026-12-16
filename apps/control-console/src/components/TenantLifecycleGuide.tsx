import type { JSX } from "react";
import "./TenantLifecycleGuide.css";

const LIFECYCLE_STAGES = [
  {
    name: "PENDING",
    detail: "Tenant request accepted by the platform API.",
  },
  {
    name: "PROVISIONING",
    detail: "Server-side tenant resources are being prepared.",
  },
  {
    name: "ACTIVE",
    detail: "Provisioning completed and tenant access is enabled.",
  },
  {
    name: "SUSPENDED",
    detail: "Access is restricted by an authorized platform action.",
  },
  {
    name: "DEACTIVATED",
    detail: "Tenant is deactivated under the approved lifecycle policy.",
  },
] as const;

/**
 * Explains the approved tenant lifecycle without implying that any tenant
 * records or transitions have been loaded from the API.
 */
export function TenantLifecycleGuide(): JSX.Element {
  return (
    <section
      className="tenant-lifecycle-guide"
      aria-labelledby="tenant-lifecycle-heading"
      data-testid="tenant-lifecycle-guide"
    >
      <div className="tenant-lifecycle-heading">
        <div>
          <h3 id="tenant-lifecycle-heading">Tenant lifecycle</h3>
          <p>Approved lifecycle states · live tenant state is not connected yet</p>
        </div>
        <span className="count-label">API INTEGRATION PENDING</span>
      </div>
      <ol className="tenant-lifecycle-list">
        {LIFECYCLE_STAGES.map((stage, index) => (
          <li key={stage.name} data-testid={`tenant-lifecycle-${stage.name.toLowerCase()}`}>
            <span className="tenant-lifecycle-index" aria-hidden="true">
              {index + 1}
            </span>
            <div>
              <strong>{stage.name}</strong>
              <p>{stage.detail}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="tenant-lifecycle-note" role="note">
        This is a lifecycle reference only. It does not represent tenant counts,
        provisioning progress, or a persisted status. Those values must come
        from the authorized server API.
      </p>
    </section>
  );
}
