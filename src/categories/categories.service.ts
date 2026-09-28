import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';

@Injectable()
export class CategoriesService {
  constructor(private db: DbService) {}

  findAll(query?: string) {
    return this.db.streamCategory.findMany({
      where: query
        ? { name: { contains: query, mode: 'insensitive' } }
        : undefined,
      orderBy: { name: 'asc' },
    });
  }
}
