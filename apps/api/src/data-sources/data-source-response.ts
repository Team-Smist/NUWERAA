export interface DataSourceResponse {
  id: string;
  name: string;
  connectorType: string;
  lifecycleState: string;
  createdAt: Date;
  activatedAt: Date | null;
  disabledAt: Date | null;
}

/** Deliberately omit connectionConfig and credentialSecretRef from every API response. */
export function toDataSourceResponse(source: {
  id: string;
  name: string;
  connectorType: string;
  lifecycleState: string;
  createdAt: Date;
  activatedAt: Date | null;
  disabledAt: Date | null;
}): DataSourceResponse {
  return {
    id: source.id,
    name: source.name,
    connectorType: source.connectorType,
    lifecycleState: source.lifecycleState,
    createdAt: source.createdAt,
    activatedAt: source.activatedAt,
    disabledAt: source.disabledAt,
  };
}
