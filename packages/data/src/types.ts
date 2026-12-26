export type FieldType = 'text' | 'money' | 'num' | 'date' | 'status' | 'pct' | 'option' | 'long' | 'ref' | 'bool';
export type Field = {
  key: string;
  label: string;
  type: FieldType;
  /** Must be filled in. */
  req?: boolean;
  /** Worked out by the server, so it is shown but never typed. */
  calc?: boolean;
  /** The record type this field links to. */
  ref?: string;
  options?: string[];
  /** Only the listed options are accepted. */
  strict?: boolean;
  negative?: boolean;
};
export type EntityDef = {
  one: string;
  /** The field that names a record. */
  label?: string;
  module: string;
  owner: string;
  portal?: Record<string, string>;
  fields: Field[];
  statuses?: string[];
};
export type Entity = EntityDef & { key: string };
export type Step = { label: string; to: string; reason?: boolean };
export type Rec = { _id: string; version?: number; steps?: Step[]; [k: string]: any };
export type Filter = Record<string, string | string[]>;
export type Action = 'view' | 'create' | 'edit' | 'delete' | 'submit' | 'approve' | 'export';
