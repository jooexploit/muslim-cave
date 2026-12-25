import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Param,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as path from 'path';
import * as fs from 'fs';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { AudioIngestionService } from '../../audio-item/audio-ingestion.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ApiResponse, UploadedImageInfo } from '@muslim-cave/types';

// Ensure upload folders exist cleanly in workspace storage
function resolveStorageSubdir(subdir: string): string {
  let cur = path.resolve(process.cwd());
  while (cur !== path.parse(cur).root) {
    if (fs.existsSync(path.join(cur, 'pnpm-workspace.yaml'))) {
      const target = path.join(cur, 'storage', subdir);
      if (!fs.existsSync(target)) fs.mkdirSync(target, { recursive: true });
      return target;
    }
    cur = path.dirname(cur);
  }
  const target = path.resolve(process.cwd(), 'storage', subdir);
  if (!fs.existsSync(target)) fs.mkdirSync(target, { recursive: true });
  return target;
}

const audioUploadDir = resolveStorageSubdir('audio');
const imageUploadDir = resolveStorageSubdir('images');

@Controller('admin')
@UseGuards(AdminAuthGuard)
export class AdminIngestionController {
  constructor(
    private readonly ingestionService: AudioIngestionService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('upload/audio')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: audioUploadDir,
        filename: (_req, file, cb) => {
          const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
          const ext = path.extname(file.originalname).toLowerCase() || '.mp3';
          cb(null, `upload-${uniqueSuffix}${ext}`);
        },
      }),
      limits: {
        fileSize: 200 * 1024 * 1024, // 200 MB limit
      },
    }),
  )
  async uploadAudio(
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<ApiResponse<any>> {
    if (!file) {
      throw new BadRequestException('Audio file is required');
    }

    // Inspect the uploaded file
    const validation = await this.ingestionService.inspectDirectFile(file.filename);

    if (validation.technicalStatus !== 'HEALTHY') {
      throw new BadRequestException(
        `File rejected: ${validation.notes || 'Invalid or unsupported audio container.'}`,
      );
    }

    return {
      success: true,
      data: {
        storageProvider: 'LOCAL_DISK',
        storageKey: file.filename,
        format: validation.format || file.mimetype || 'audio/mpeg',
        durationSeconds: validation.durationSeconds,
        bitrateKbps: validation.bitrateKbps,
        fileSizeBytes: validation.fileSizeBytes?.toString(),
        acceptsRanges: validation.acceptsRanges,
        originalFilename: file.originalname,
        technicalStatus: validation.technicalStatus,
        technicalNotes: validation.notes,
      },
      timestamp: new Date().toISOString(),
    };
  }

  @Post('upload/image')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: imageUploadDir,
        filename: (_req, file, cb) => {
          const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
          const mime = file.mimetype.toLowerCase();
          let ext = '.jpg';
          if (mime === 'image/png') ext = '.png';
          else if (mime === 'image/webp') ext = '.webp';
          cb(null, `img-${uniqueSuffix}${ext}`);
        },
      }),
      fileFilter: (_req, file, cb) => {
        const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
        if (allowedMimes.includes(file.mimetype.toLowerCase())) {
          cb(null, true);
        } else {
          cb(
            new BadRequestException(
              `Invalid image format (${file.mimetype}). Permitted formats: JPG, PNG, WebP.`,
            ),
            false,
          );
        }
      },
      limits: {
        fileSize: 10 * 1024 * 1024, // 10 MB limit
      },
    }),
  )
  async uploadImage(
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<ApiResponse<{ url: string; filename: string }>> {
    if (!file) {
      throw new BadRequestException('Image file is required');
    }

    // Verify image magic bytes on disk to prevent disguised scripts
    const filePath = path.join(imageUploadDir, file.filename);
    try {
      const buffer = await fs.promises.readFile(filePath);
      const isJpeg = buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
      const isPng = buffer.length > 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
      const isWebp = buffer.length > 12 && buffer.toString('utf-8', 0, 4) === 'RIFF' && buffer.toString('utf-8', 8, 12) === 'WEBP';

      if (!isJpeg && !isPng && !isWebp) {
        await fs.promises.unlink(filePath).catch(() => {});
        throw new BadRequestException(
          'File signature validation failed. File header does not match valid JPEG, PNG, or WebP image data.',
        );
      }
    } catch (err: any) {
      if (fs.existsSync(filePath)) {
        await fs.promises.unlink(filePath).catch(() => {});
      }
      throw err instanceof BadRequestException ? err : new BadRequestException('Failed to validate image data.');
    }

    return {
      success: true,
      data: {
        url: `/api/images/${file.filename}`,
        filename: file.filename,
      },
      timestamp: new Date().toISOString(),
    };
  }

  @Get('images')
  async listImages(): Promise<ApiResponse<UploadedImageInfo[]>> {
    const files = await fs.promises.readdir(imageUploadDir);
    const images: UploadedImageInfo[] = [];

    for (const file of files) {
      if (file.startsWith('.')) continue;
      const fullPath = path.join(imageUploadDir, file);
      const stat = await fs.promises.stat(fullPath);
      if (!stat.isFile()) continue;

      const ext = path.extname(file).toLowerCase();
      let mimeType = 'image/jpeg';
      if (ext === '.png') mimeType = 'image/png';
      else if (ext === '.webp') mimeType = 'image/webp';
      else if (ext === '.svg') mimeType = 'image/svg+xml';
      else if (ext === '.gif') mimeType = 'image/gif';

      images.push({
        filename: file,
        url: `/api/images/${file}`,
        sizeBytes: stat.size,
        mimeType,
        createdAt: stat.birthtime.toISOString(),
      });
    }

    images.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      success: true,
      data: images,
      timestamp: new Date().toISOString(),
    };
  }

  @Delete('images/:filename')
  async deleteImage(@Param('filename') filename: string): Promise<ApiResponse<{ deleted: boolean }>> {
    if (!filename || filename.includes('..') || filename.includes('\0')) {
      throw new BadRequestException('Invalid filename');
    }
    const fullPath = path.join(imageUploadDir, filename);
    if (fs.existsSync(fullPath)) {
      await fs.promises.unlink(fullPath);
    }
    return {
      success: true,
      data: { deleted: true },
      timestamp: new Date().toISOString(),
    };
  }

  @Post('ingest/validate-url')
  async validateExternalUrl(
    @Body('url') externalUrl?: string,
  ): Promise<ApiResponse<any>> {
    if (!externalUrl?.trim()) {
      throw new BadRequestException('URL is required');
    }

    const validation = await this.ingestionService.inspectExternalUrl(
      externalUrl.trim(),
    );

    return {
      success: true,
      data: {
        externalUrl: externalUrl.trim(),
        technicalStatus: validation.technicalStatus,
        format: validation.format,
        durationSeconds: validation.durationSeconds,
        bitrateKbps: validation.bitrateKbps,
        fileSizeBytes: validation.fileSizeBytes?.toString(),
        acceptsRanges: validation.acceptsRanges,
        technicalNotes: validation.notes,
      },
      timestamp: new Date().toISOString(),
    };
  }

  @Post('sources/:id/recheck')
  async recheckSource(@Param('id') id: string): Promise<ApiResponse<any>> {
    const result = await this.ingestionService.ingestSource(id);

    return {
      success: true,
      data: {
        id: result.audioSourceId,
        technicalStatus: result.technicalStatus,
        durationSeconds: result.durationSeconds,
        format: result.format,
        bitrateKbps: result.bitrateKbps,
        acceptsRanges: result.acceptsRanges,
        technicalNotes: result.notes,
      },
      timestamp: new Date().toISOString(),
    };
  }
}
