import { onRequest, Request } from "firebase-functions/v2/https";

export type HttpRequest = Request;
export type HttpResponse = Parameters<Parameters<typeof onRequest>[0]>[1];
