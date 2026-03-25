import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { SearchService } from './search.service';

@ApiTags('Search')
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @ApiOperation({ summary: 'Recherche globale avec scoring' })
  @ApiQuery({ name: 'q', required: true, description: 'Terme de recherche' })
  async globalSearch(@Query('q') query: string) {
    if (!query) return [];
    return this.searchService.globalSearch(query);
  }
}
