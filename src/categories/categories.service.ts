import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';

@Injectable()
export class CategoriesService {
  constructor(private db: DbService) {}

  findAll() {
    return this.db.streamCategory.findMany({ orderBy: { name: 'asc' } });
  }
}
