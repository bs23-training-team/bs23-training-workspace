import { IsString, IsArray, IsOptional, ValidateNested, IsInt } from 'class-validator';
import { Type } from 'class-transformer';

// ১. Lesson DTO 
export class CreateLessonDto {
    @IsString()
    workspaceId: string;

    @IsString()
    title: string;

    @IsString()
    filePath: string; //supabase file path

    @IsOptional()
    codeExamples?: any; // for JSON data

    @IsInt()
order: number;

    @IsOptional()
    references?: any; // for JSON data
}

// ২. Module DTO (CourseModule table)
export class CreateModuleDto {
    @IsString()
    workspaceId: string;

    @IsString()
    title: string;

    @IsOptional()
    @IsString()
    description?: string;

    @IsInt()
    order: number;

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    videos?: string[];

    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CreateLessonDto)
    lessons: CreateLessonDto[];
}

// ৩. Main Course DTO (Course table)
export class CreateCourseDto {
    @IsString()
    workspaceId: string;

    @IsString()
    title: string;

    @IsString()
    slug: string;

    @IsString()
    description: string;

    @IsArray()
    @IsString({ each: true })
    targetSkills: string[];

    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CreateModuleDto)
    modules: CreateModuleDto[];
}