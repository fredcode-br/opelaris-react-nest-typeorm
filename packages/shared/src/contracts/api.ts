/** Formato padrão de erro devolvido pela API em todas as respostas 4xx/5xx. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export interface ApiErrorDetail {
  path: string;
  message: string;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  database: 'up' | 'down';
  timestamp: string;
}
