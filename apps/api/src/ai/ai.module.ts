import { Module } from '@nestjs/common';
import { AppConfig } from '../config/app-config';
import {
  EMBEDDING_PROVIDER,
  type EmbeddingProvider,
  LLM_PROVIDER,
  type LlmProvider,
} from './ai.types';
import { MockEmbeddingProvider, MockLlmProvider } from './mock.providers';
import { OllamaEmbeddingProvider } from './ollama-embedding.provider';
import { OllamaLlmProvider } from './ollama-llm.provider';

/** Picks the LLM and embedding implementations from LLM_PROVIDER / EMBEDDING_PROVIDER. */
@Module({
  providers: [
    {
      provide: LLM_PROVIDER,
      inject: [AppConfig],
      useFactory: (config: AppConfig): LlmProvider =>
        config.llmProvider === 'mock'
          ? new MockLlmProvider()
          : new OllamaLlmProvider({ baseUrl: config.ollamaUrl, model: config.llmModel }),
    },
    {
      provide: EMBEDDING_PROVIDER,
      inject: [AppConfig],
      useFactory: (config: AppConfig): EmbeddingProvider =>
        config.embeddingProvider === 'mock'
          ? new MockEmbeddingProvider()
          : new OllamaEmbeddingProvider({
              baseUrl: config.ollamaUrl,
              model: config.embeddingModel,
            }),
    },
  ],
  exports: [LLM_PROVIDER, EMBEDDING_PROVIDER],
})
export class AiModule {}
