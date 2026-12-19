import { Amplify } from 'aws-amplify';

export interface AmplifyOutputsLike {
  auth?: Record<string, unknown>;
  data?: Record<string, unknown>;
  custom?: {
    API?: Record<
      string,
      {
        endpoint: string;
        region: string;
        apiName?: string;
      }
    >;
  };
  [key: string]: unknown;
}

let resolvedApiEndpoint = '';

/**
 * Configures AWS Amplify Gen 2 in the React frontend using the generated
 * `amplify_outputs.json` file (created after running `npx ampx sandbox`).
 */
export function configureSecretSantaAmplify(outputs: AmplifyOutputsLike): string {
  Amplify.configure(outputs as Parameters<typeof Amplify.configure>[0]);

  const apiConfig = outputs.custom?.API?.SecretSantaApi;
  if (apiConfig?.endpoint) {
    resolvedApiEndpoint = apiConfig.endpoint.replace(/\/+$/, '');
    const existing = Amplify.getConfig();
    Amplify.configure({
      ...existing,
      API: {
        ...existing.API,
        REST: {
          SecretSantaApi: {
            endpoint: resolvedApiEndpoint,
            region: apiConfig.region,
          },
        },
      },
    });
  }

  return resolvedApiEndpoint;
}

export function getConfiguredApiEndpoint(): string {
  return resolvedApiEndpoint;
}
