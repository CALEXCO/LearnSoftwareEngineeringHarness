import { randomUUID } from 'node:crypto';

// Building blocks for the answer schemas and the messages to the AI

export const text = { type: 'string' };
export const texts = { type: 'array', items: text };
export const object = (properties: Record<string, object>) =>
  ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
export const optional = (schema: object) => ({ anyOf: [schema, { type: 'null' }] });

/** Separates the parts with an unpredictable marker, so that outside text cannot close its own part and invent another. */
export function compose(parts: Record<string, string>): string {
  const marker = randomUUID().slice(0, 8);
  return Object.entries(parts).map(([n, t]) => `<${n}_${marker}>\n${t}\n</${n}_${marker}>`).join('\n\n');
}
