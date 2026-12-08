import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { SourceKind } from '@jobradar/shared';
import { Model } from 'mongoose';
import { CAREER_PAGE_CONFIGS, type CareerPageConfig } from './career-pages.config';
import { type ExtractionCache, Source } from './source.schema';

@Injectable()
export class SourcesService implements OnModuleInit {
  constructor(
    @InjectModel(Source.name) private readonly sourceModel: Model<Source>,
    @Inject(CAREER_PAGE_CONFIGS) private readonly careerPages: CareerPageConfig[],
  ) {}

  async onModuleInit(): Promise<void> {
    await this.syncConfig();
  }

  /**
   * Makes sure every configured career page exists. Company and URL follow the config;
   * `enabled` is only set on insert, so an admin's choice survives restarts.
   */
  async syncConfig(): Promise<void> {
    if (this.careerPages.length === 0) return;
    await this.sourceModel.bulkWrite(
      this.careerPages.map((page) => ({
        updateOne: {
          filter: { _id: page.id },
          update: {
            $set: { company: page.company, url: page.url, kind: SourceKind.AiCareerPage },
            $setOnInsert: { enabled: true, extractionCache: null },
          },
          upsert: true,
        },
      })),
    );
  }

  findAll(): Promise<Source[]> {
    return this.sourceModel.find({}, { extractionCache: 0 }).sort({ _id: 1 }).lean().exec();
  }

  findEnabledAiSources(): Promise<Source[]> {
    return this.sourceModel
      .find({ kind: SourceKind.AiCareerPage, enabled: true }, { extractionCache: 0 })
      .sort({ _id: 1 })
      .lean()
      .exec();
  }

  async getExtractionCache(sourceId: string): Promise<ExtractionCache | null> {
    const doc = await this.sourceModel.findById(sourceId, { extractionCache: 1 }).lean().exec();
    return doc?.extractionCache ?? null;
  }

  async setExtractionCache(sourceId: string, cache: ExtractionCache): Promise<void> {
    await this.sourceModel
      .updateOne({ _id: sourceId }, { $set: { extractionCache: cache } })
      .exec();
  }
}
