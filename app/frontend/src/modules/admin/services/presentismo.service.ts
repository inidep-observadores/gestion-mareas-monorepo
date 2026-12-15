import httpClient from '@/config/http/http.client';
import type { PlanillaMensualResponse } from '../interfaces/planilla-mensual.interface';
import type { PlanillaFrancosResponse } from '../interfaces/planilla-francos.interface';

const presentismoApi = {
  obtenerPlanillaMensual: async (year: number, month: number): Promise<PlanillaMensualResponse> => {
    const { data } = await httpClient.get<PlanillaMensualResponse>('/presentismo/mensual', {
      params: { 
        year, 
        month
      }
    });
    return data;
  },
  obtenerPlanillaFrancos: async (year: number, month: number): Promise<PlanillaFrancosResponse> => {
    const { data } = await httpClient.get<PlanillaFrancosResponse>('/presentismo/francos', {
      params: {
        year,
        month
      }
    });
    return data;
  }
};

export default presentismoApi;
