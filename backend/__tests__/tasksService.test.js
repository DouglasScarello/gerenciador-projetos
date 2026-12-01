const tasksService = require('../services/tasksService');
const tasksRepository = require('../repositories/tasksRepository');
const projectsRepository = require('../repositories/projectsRepository');
const AppError = require('../utils/AppError');

jest.mock('../repositories/tasksRepository');
jest.mock('../repositories/projectsRepository');

describe('tasksService', () => {
    afterEach(() => {
        jest.clearAllMocks();
    });

    test('deve criar uma tarefa com title e description quando o projeto pertencer ao usuario', async () => {
        projectsRepository.findByIdAndOwner.mockResolvedValue({ id: 1, title: 'Projeto Alpha', owner_id: 10 });
        tasksRepository.create.mockResolvedValue({
            id: 101,
            title: 'Implementar Auth',
            description: 'Usar JWT em cookies',
            status: 'todo',
            project_id: 1,
            created_at: new Date().toISOString()
        });

        const result = await tasksService.createTask(
            1,
            { title: 'Implementar Auth', description: 'Usar JWT em cookies' },
            10
        );

        expect(projectsRepository.findByIdAndOwner).toHaveBeenCalledWith(1, 10);
        expect(tasksRepository.create).toHaveBeenCalledWith(
            'Implementar Auth',
            'Usar JWT em cookies',
            'todo',
            1,
            'none',
            'feature',
            null
        );
        expect(result).toMatchObject({
            id: 101,
            title: 'Implementar Auth',
            description: 'Usar JWT em cookies',
            status: 'todo',
            priority: 'none',
            label: 'feature',
            projectId: 1
        });
    });

    test('deve lancar AppError 404 se o projeto nao pertencer ao usuario', async () => {
        projectsRepository.findByIdAndOwner.mockResolvedValue(null);

        await expect(
            tasksService.createTask(1, { title: 'Hack' }, 999)
        ).rejects.toThrow(AppError);

        expect(tasksRepository.create).not.toHaveBeenCalled();
    });

    test('deve atualizar o status de uma tarefa corretamente', async () => {
        tasksRepository.update.mockResolvedValue({
            id: 101,
            title: 'Implementar Auth',
            description: 'Concluido',
            status: 'done',
            priority: 'high',
            label: 'bug',
            project_id: 1,
            created_at: new Date().toISOString()
        });

        const result = await tasksService.updateTask(101, { status: 'done' }, 10);

        // Só o campo enviado chega ao repository — nada de mandar os outros
        // como null e deixar o COALESCE decidir.
        expect(tasksRepository.update).toHaveBeenCalledWith(101, { status: 'done' }, 10);
        expect(result.status).toBe('done');
    });

    test('nao deve mandar campo ausente pro repository (regressao do COALESCE)', async () => {
        tasksRepository.update.mockResolvedValue({ id: 101, title: 'x', status: 'todo', project_id: 1 });

        await tasksService.updateTask(101, { priority: 'high' }, 10);

        const camposEnviados = tasksRepository.update.mock.calls[0][1];
        expect(Object.keys(camposEnviados)).toEqual(['priority']);
        expect(camposEnviados).not.toHaveProperty('title');
        expect(camposEnviados).not.toHaveProperty('dueDate');
    });

    test('deve permitir limpar o prazo mandando dueDate null', async () => {
        tasksRepository.update.mockResolvedValue({ id: 101, title: 'x', status: 'todo', due_date: null, project_id: 1 });

        const result = await tasksService.updateTask(101, { dueDate: null }, 10);

        // null precisa chegar como null (= limpa). Com COALESCE isso era
        // interpretado como "mantém o valor atual" e o prazo nunca saía.
        expect(tasksRepository.update).toHaveBeenCalledWith(101, { dueDate: null }, 10);
        expect(result.dueDate).toBeNull();
    });

    test('deve rejeitar status fora do dominio com 400, nao gravar no banco', async () => {
        await expect(
            tasksService.updateTask(101, { status: 'abacaxi' }, 10)
        ).rejects.toMatchObject({ status: 400 });

        expect(tasksRepository.update).not.toHaveBeenCalled();
    });

    test('deve rejeitar prioridade invalida na criacao', async () => {
        projectsRepository.findByIdAndOwner.mockResolvedValue({ id: 1, owner_id: 10 });

        await expect(
            tasksService.createTask(1, { title: 'x', priority: 'urgentissimo' }, 10)
        ).rejects.toMatchObject({ status: 400 });

        expect(tasksRepository.create).not.toHaveBeenCalled();
    });

    test('title null deve virar 400, nao TypeError 500', async () => {
        // Antes: `data.title.trim()` estourava "Cannot read properties of null".
        await expect(
            tasksService.updateTask(101, { title: null }, 10)
        ).rejects.toMatchObject({ status: 400 });

        expect(tasksRepository.update).not.toHaveBeenCalled();
    });

    test('corpo vazio deve dar 400 em vez de UPDATE sem SET', async () => {
        await expect(
            tasksService.updateTask(101, {}, 10)
        ).rejects.toMatchObject({ status: 400 });

        expect(tasksRepository.update).not.toHaveBeenCalled();
    });

    test('deve lancar erro ao tentar atualizar tarefa inexistente ou de outro usuario', async () => {
        tasksRepository.update.mockResolvedValue(null);

        await expect(
            tasksService.updateTask(999, { status: 'done' }, 10)
        ).rejects.toThrow(AppError);
    });
});
