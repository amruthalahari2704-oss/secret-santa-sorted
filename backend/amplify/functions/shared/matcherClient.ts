import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { HttpError } from './http.ts';
import type { MatcherInvokeRequest, MatcherInvokeResponse } from './types.ts';

/**
 * Clean integration boundary for Member 3's Secret Santa matching algorithm.
 */
export interface MatcherClient {
  generateAssignments(input: MatcherInvokeRequest): Promise<MatcherInvokeResponse>;
}

/**
 * Invokes Member 3's matching AWS Lambda synchronously via AWS SDK v3.
 */
export class LambdaMatcherClient implements MatcherClient {
  private readonly lambdaClient: LambdaClient;
  private readonly functionName: string;

  constructor(functionName: string, lambdaClient = new LambdaClient({})) {
    this.functionName = functionName;
    this.lambdaClient = lambdaClient;
  }

  async generateAssignments(input: MatcherInvokeRequest): Promise<MatcherInvokeResponse> {
    if (!this.functionName) {
      throw new HttpError(
        500,
        'MATCHER_NOT_CONFIGURED',
        'MATCHER_FUNCTION_NAME environment variable is not configured.'
      );
    }

    const command = new InvokeCommand({
      FunctionName: this.functionName,
      InvocationType: 'RequestResponse',
      Payload: Buffer.from(JSON.stringify(input), 'utf-8'),
    });

    const result = await this.lambdaClient.send(command);

    if (!result.Payload) {
      throw new HttpError(
        502,
        'EMPTY_MATCHER_RESPONSE',
        'Matching Lambda returned an empty payload.'
      );
    }

    const rawText = Buffer.from(result.Payload).toString('utf-8');
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new HttpError(
        502,
        'INVALID_MATCHER_JSON',
        'Matching Lambda returned non-JSON output.'
      );
    }

    if (result.FunctionError) {
      const errorObj = parsed as { errorMessage?: string; errorType?: string };
      const message = errorObj.errorMessage ?? 'Matching Lambda failed to compute assignments.';

      if (message.includes('MATCHER_NOT_IMPLEMENTED')) {
        throw new HttpError(
          501,
          'MATCHER_NOT_IMPLEMENTED',
          'Matching algorithm placeholder reached. Deploy GenerateAssignmentsFunction and configure MATCHER_FUNCTION_NAME.'
        );
      }

      // Avoid echoing potentially sensitive runtime details from unhandled matcher exceptions.
      throw new HttpError(
        502,
        'MATCHER_INVOCATION_FAILED',
        'Matching Lambda failed to compute assignments.'
      );
    }

    // Support both direct MatcherInvokeResponse and API-style { statusCode, body } payloads
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'statusCode' in parsed &&
      'body' in parsed
    ) {
      const wrapped = parsed as { statusCode: number; body: string };
      let bodyParsed: MatcherInvokeResponse & {
        error?: { code?: string; message?: string };
      };
      try {
        bodyParsed = JSON.parse(wrapped.body) as MatcherInvokeResponse & {
          error?: { code?: string; message?: string };
        };
      } catch {
        throw new HttpError(
          502,
          'INVALID_MATCHER_JSON',
          'Matching Lambda returned an invalid wrapped JSON body.'
        );
      }
      if (wrapped.statusCode >= 400) {
        throw new HttpError(
          wrapped.statusCode,
          bodyParsed.error?.code ?? 'MATCHER_ERROR',
          bodyParsed.error?.message ?? 'Matching Lambda returned an error status.'
        );
      }
      if (bodyParsed.exchangeId !== input.exchangeId || !Array.isArray(bodyParsed.assignments)) {
        throw new HttpError(
          502,
          'INVALID_MATCHER_RESULT',
          'Matching Lambda returned a mismatched exchangeId or invalid assignments list.'
        );
      }
      return bodyParsed;
    }

    const direct = parsed as MatcherInvokeResponse;
    if (
      typeof direct !== 'object' ||
      direct === null ||
      direct.exchangeId !== input.exchangeId ||
      !Array.isArray(direct.assignments)
    ) {
      throw new HttpError(
        502,
        'INVALID_MATCHER_RESULT',
        'Matching Lambda returned a mismatched exchangeId or invalid assignments list.'
      );
    }

    return direct;
  }
}
