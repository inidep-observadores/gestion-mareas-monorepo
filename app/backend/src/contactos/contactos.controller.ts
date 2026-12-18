import { Controller, Get, Param, ParseEnumPipe, Query } from '@nestjs/common';
import { Auth } from '../auth/decorators';
import { ValidRoles } from '../auth/interfaces';
import { ContactosService } from './contactos.service';
import { SearchContactosDto } from './dto/search-contactos.dto';
import { ContactosViewType } from './interfaces/contactos-data.interface';

const ALLOWED_VIEWS = ['contactos', 'buques', 'designaciones'] as const;

@Controller('contactos')
@Auth(
  ValidRoles.admin,
  ValidRoles.coordinador,
  ValidRoles.asistente,
  ValidRoles.tecnico,
)
export class ContactosController {
  constructor(private readonly contactosService: ContactosService) {}

  @Get('metadata')
  getMetadata() {
    return this.contactosService.getMetadata();
  }

  @Get('search')
  search(@Query() query: SearchContactosDto) {
    return this.contactosService.search(query);
  }

  @Get('detalle/:view/:id')
  getDetalle(
    @Param('view', new ParseEnumPipe(ALLOWED_VIEWS)) view: ContactosViewType,
    @Param('id') id: string,
  ) {
    return this.contactosService.getDetalle(view, id);
  }
}
