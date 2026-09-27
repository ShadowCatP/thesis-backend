import { Test, TestingModule } from '@nestjs/testing';
import { CategoriesService } from './categories.service';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { DbService } from '../db/db.service';
import { createMockCategory } from '../common/utils/test-mocks';

describe('CategoriesService', () => {
  let service: CategoriesService;
  let dbService: DeepMockProxy<DbService>;

  beforeEach(async () => {
    jest.clearAllMocks();
    dbService = mockDeep();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoriesService,
        { provide: DbService, useValue: dbService },
      ],
    }).compile();

    service = module.get<CategoriesService>(CategoriesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('should return all categories in ascending order by name', async () => {
      const mockCategories = createMockCategory([
        { slug: 'category-1', name: 'Category 1' },
        { slug: 'category-2', name: 'Category 2' },
      ]);
      dbService.streamCategory.findMany.mockResolvedValue(mockCategories);

      const res = await service.findAll();

      expect(res).toEqual(mockCategories);
      expect(dbService.streamCategory.findMany).toHaveBeenCalledTimes(1);
      expect(res.map((category) => category.name)).toEqual([
        'Category 1',
        'Category 2',
      ]);
    });

    it('should filter categories by name query', async () => {
      const mockCategories = createMockCategory([
        { slug: 'gaming', name: 'Gaming' },
      ]);
      dbService.streamCategory.findMany.mockResolvedValue(mockCategories);

      const result = await service.findAll('gam');

      expect(result).toEqual(mockCategories);
      expect(dbService.streamCategory.findMany).toHaveBeenCalledWith({
        where: { name: { contains: 'gam', mode: 'insensitive' } },
        orderBy: { name: 'asc' },
      });
    });
  });
});
