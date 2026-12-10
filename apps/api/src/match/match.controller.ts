import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
  ApiUnsupportedMediaTypeResponse,
} from '@nestjs/swagger';
import {
  CV_PDF_MAX_BYTES,
  CV_TEXT_MAX_LENGTH,
  CV_TEXT_MIN_LENGTH,
  MATCH_RESULTS_LIMIT,
  MatchResponse,
  MatchTextBody,
} from '@radar/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ApiZodResponse } from '../docs/zod-openapi';
import { extractPdfText, type UploadedCv } from './cv-text';
import { CV_SOURCE, MatchService } from './match.service';

const textBody = new ZodValidationPipe(MatchTextBody);

@ApiTags('match')
@Controller('match')
export class MatchController {
  constructor(private readonly matcher: MatchService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: CV_PDF_MAX_BYTES, files: 1 } }))
  @ApiOperation({
    summary: `Ranks the ${MATCH_RESULTS_LIMIT} closest jobs for a CV and lists the skills it lacks`,
    description:
      'Send the CV as a PDF (multipart field "file") or as plain text ("text"). The CV is processed in memory and never stored.',
  })
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: `PDF, at most ${CV_PDF_MAX_BYTES} bytes`,
        },
        text: { type: 'string', minLength: CV_TEXT_MIN_LENGTH, maxLength: CV_TEXT_MAX_LENGTH },
      },
    },
  })
  @ApiZodResponse(MatchResponse)
  @ApiBadRequestResponse({ description: 'Neither a PDF nor a valid text was sent' })
  @ApiPayloadTooLargeResponse({ description: 'The PDF is larger than the limit' })
  @ApiUnsupportedMediaTypeResponse({ description: 'The file is not a PDF' })
  @ApiUnprocessableEntityResponse({ description: 'The PDF has no readable text' })
  @ApiServiceUnavailableResponse({ description: 'The AI service is not available' })
  async match(
    @UploadedFile() file: UploadedCv | undefined,
    @Body() body: unknown,
  ): Promise<MatchResponse> {
    if (file) return this.matcher.match(await extractPdfText(file), CV_SOURCE.PDF);
    return this.matcher.match(textBody.transform(body).text, CV_SOURCE.TEXT);
  }
}
