/**
 * Voxi.by — Единый облачный сценарий VoxEngine (Voximplant.ru + Yandex Realtime API)
 * Схема 1: Подключение через внутреннюю SIP-линию Виртуальной АТС клиента (А1, МТС, Unitalk, Битрикс24).
 *
 * Секреты в панели управления Voximplant (Настройки -> Secrets):
 *   - yandex_api_key          : API-ключ сервисного аккаунта Yandex Cloud (yc.ai.foundationModels.execute)
 *   - yandex_folder_id        : ID каталога Yandex Cloud (например, b1g...)
 *   - voxi_webhook_url        : https://voxi.by/api/voice-webhook
 *   - voxi_webhook_secret     : значение VOXI_VOICE_WEBHOOK_SECRET из .env на hoster.by
 */

require(Modules.OpenAI);

VoxEngine.addEventListener(AppEvents.CallAlerting, async (e) => {
  const incomingCall = e.call;
  const callerNumber = e.callerid || '';
  const destination = e.destination || '';
  const toURI = e.toURI || '';
  const fromURI = e.fromURI || '';
  const sipRegHeader = (e.headers && (e.headers['VI-SIP-Reg-ID'] || e.headers['X-SIP-Reg-ID'])) || '';
  const diversionHeader =
    (e.headers &&
      (e.headers['Diversion'] ||
        e.headers['History-Info'] ||
        e.headers['X-Diversion'] ||
        e.headers['X-Forwarded-For-Ext'])) ||
    '';

  const WEBHOOK_URL = VoxEngine.getSecretValue('voxi_webhook_url') || 'https://voxi.by/api/voice-webhook';
  const WEBHOOK_SECRET = VoxEngine.getSecretValue('voxi_webhook_secret') || '';
  const YANDEX_API_KEY = VoxEngine.getSecretValue('yandex_api_key') || '';
  const YANDEX_FOLDER_ID = VoxEngine.getSecretValue('yandex_folder_id') || '';

  const callId = 'vox-' + incomingCall.id();
  let callAnsweredAtMs = 0;
  let aiEndedAtMs = 0;
  let endedReason = 'customer-ended-call';
  let userId = '';
  let realtimeClient = null;
  let maxDurationTimer = null;
  let farewellTimer = null;
  let transferTimeoutTimer = null;
  let reportSent = false;
  let isTransferring = false;

  const transcript = [];
  const capturedFromTools = {};

  function nowTimeLabel() {
    const d = new Date(Date.now() + 3 * 3600 * 1000); // Europe/Minsk UTC+3
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mm = String(d.getUTCMinutes()).padStart(2, '0');
    return hh + ':' + mm;
  }

  async function postWebhook(payload, timeoutSec) {
    const res = await Net.httpRequestAsync(WEBHOOK_URL, {
      method: 'POST',
      headers: [
        'Content-Type: application/json',
        'X-Voxi-Voice-Secret: ' + WEBHOOK_SECRET,
      ],
      postData: JSON.stringify(payload),
      timeout: timeoutSec || 5,
    });
    if (res.code >= 200 && res.code < 300 && res.text) {
      try {
        return JSON.parse(res.text);
      } catch (_) {
        return null;
      }
    }
    return null;
  }

  async function sendEndOfCallReport() {
    if (reportSent || !callAnsweredAtMs || !userId) return;
    reportSent = true;
    const billableEndMs = aiEndedAtMs > 0 ? aiEndedAtMs : Date.now();
    const durationSeconds = Math.max(0, Math.round((billableEndMs - callAnsweredAtMs) / 1000));
    try {
      await postWebhook(
        {
          type: 'end-of-call-report',
          callId: callId,
          userId: userId,
          callerNumber: callerNumber,
          destination: destination,
          diversionHeader: diversionHeader,
          durationSeconds: durationSeconds,
          endedReason: endedReason,
          transcript: transcript,
          capturedData: capturedFromTools,
        },
        6
      );
    } catch (err) {
      Logger.write('[Voxi] end-of-call-report error: ' + err);
    }
  }

  async function cleanupAndTerminate() {
    if (farewellTimer) {
      clearTimeout(farewellTimer);
      farewellTimer = null;
    }
    if (transferTimeoutTimer) {
      clearTimeout(transferTimeoutTimer);
      transferTimeoutTimer = null;
    }
    if (maxDurationTimer) {
      clearTimeout(maxDurationTimer);
      maxDurationTimer = null;
    }
    if (realtimeClient) {
      try {
        realtimeClient.close();
      } catch (_) {}
      realtimeClient = null;
    }
    await sendEndOfCallReport();
    VoxEngine.terminate();
  }

  // 1. ПРЕДВАРИТЕЛЬНАЯ ПРОВЕРКА ДО СНЯТИЯ ТРУБКИ (0 BYN расхода при паузе / спаме / лимите 100 BYN)
  let authData = null;
  try {
    authData = await postWebhook(
      {
        type: 'assistant-request',
        callId: callId,
        sipRegistrationId: sipRegHeader,
        destination: destination,
        toURI: toURI,
        fromURI: fromURI,
        callerNumber: callerNumber,
        diversionHeader: diversionHeader,
      },
      3
    );
  } catch (err) {
    Logger.write('[Voxi] assistant-request failed: ' + err);
  }

  if (!authData || !authData.allow || !authData.userId || !YANDEX_API_KEY || !YANDEX_FOLDER_ID) {
    Logger.write('[Voxi] Call declined before answer (failover to main PBX line): ' + JSON.stringify(authData));
    incomingCall.reject();
    VoxEngine.terminate();
    return;
  }

  userId = String(authData.userId);
  const cfg = authData.assistant || {};
  const realtimeModel = cfg.realtimeModel || 'speech-realtime-250923';
  const voiceName = cfg.voice || 'marina';
  const voiceRole = cfg.role || 'friendly';
  const maxDurationSec = Math.min(300, Math.max(30, Number(cfg.maxDurationSeconds) || 300));
  const forwardingNumber = cfg.forwardingPhoneNumber || '';
  const lineCallerId = cfg.lineCallerId || '';
  const whisperMessage = cfg.whisperMessage || 'Секунду, соединяю вас с дежурным менеджером, оставайтесь на линии.';
  const endCallMessage =
    cfg.endCallMessage ||
    'Время автоматической консультации подошло к концу. Я передала ваш контакт администратору компании — мы перезвоним вам в ближайшие минуты. Всего доброго!';
  const sipRegIdNumeric = Number(authData.sipRegistrationId) || undefined;

  // 2. СНЯТИЕ ТРУБКИ И ОТКРЫТИЕ ПОТОКА YANDEX REALTIME API
  incomingCall.addEventListener(CallEvents.Disconnected, () => {
    if (!isTransferring) {
      cleanupAndTerminate();
    }
  });
  incomingCall.addEventListener(CallEvents.Failed, () => {
    endedReason = 'call-failed';
    cleanupAndTerminate();
  });

  incomingCall.answer();
  callAnsweredAtMs = Date.now();

  try {
    realtimeClient = await OpenAI.createRealtimeAPIClient({
      apiKey: YANDEX_API_KEY,
      baseUrl: 'https://ai.api.cloud.yandex.net/v1',
      model: 'gpt://' + YANDEX_FOLDER_ID + '/' + realtimeModel,
      onWebSocketClose: () => {
        if (!isTransferring) {
          cleanupAndTerminate();
        }
      },
    });

    // Конфигурация голоса LiveTTS, системного промпта, Server VAD и инструментов записи в календарь
    realtimeClient.sessionUpdate({
      session: {
        instructions: cfg.systemPrompt || '',
        output_modalities: ['audio', 'text'],
        audio: {
          output: {
            voice: voiceName,
            role: voiceRole,
          },
        },
        input_audio_transcription: {
          model: 'general',
        },
        turn_detection: {
          type: 'server_vad',
          threshold: 0.5,
          prefix_padding_ms: 250,
          silence_duration_ms: 550,
        },
        tools: cfg.tools || [],
        tool_choice: 'auto',
      },
    });

    // Полный дуплекс с поддержкой мгновенного перебивания (barge-in)
    incomingCall.sendMediaTo(realtimeClient);
    realtimeClient.sendMediaTo(incomingCall);

    // Сбор текстовых реплик абонента и ассистента только в оперативной памяти сеанса
    realtimeClient.addEventListener(OpenAI.RealtimeAPIEvents.ConversationItemInputAudioTranscriptionCompleted, (ev) => {
      const txt = ev && ev.data && ev.data.payload && ev.data.payload.transcript;
      if (txt && String(txt).trim()) {
        transcript.push({ speaker: 'caller', text: String(txt).trim(), time: nowTimeLabel() });
      }
    });

    realtimeClient.addEventListener(OpenAI.RealtimeAPIEvents.ResponseAudioTranscriptDone, (ev) => {
      const txt = ev && ev.data && ev.data.payload && ev.data.payload.transcript;
      if (txt && String(txt).trim()) {
        transcript.push({ speaker: 'assistant', text: String(txt).trim(), time: nowTimeLabel() });
      }
    });

    // При перебивании абонентом немедленно очищаем буфер воспроизведения в телефонную линию
    realtimeClient.addEventListener(OpenAI.RealtimeAPIEvents.InputAudioBufferSpeechStarted, () => {
      if (realtimeClient && typeof realtimeClient.clearMediaBuffer === 'function') {
        realtimeClient.clearMediaBuffer();
      }
    });

    // Обработка вызовов инструментов (YCLIENTS / Google Calendar + живой перевод на менеджера)
    realtimeClient.addEventListener(OpenAI.RealtimeAPIEvents.ResponseFunctionCallArgumentsDone, async (ev) => {
      const payload = (ev && ev.data && ev.data.payload) || {};
      const fnCallId = payload.call_id || 'fn_1';
      const fnName = payload.name || '';
      let args = {};
      try {
        args = JSON.parse(payload.arguments || '{}');
      } catch (_) {}

      if (fnName === 'transfer_to_manager' && forwardingNumber) {
        if (isTransferring) return;
        isTransferring = true;

        // 1. Озвучиваем клиенту фразу перевода, не закрывая сессию ИИ до реального ответа менеджера
        if (realtimeClient && whisperMessage) {
          try {
            realtimeClient.responseCreate({
              response: {
                instructions: 'Произнеси коротко и вежливо перед соединением: ' + whisperMessage,
              },
            });
          } catch (_) {}
        }

        let transferResolved = false;
        // Для внешних номеров (+375...) передаём собственный callerid SIP-линии клиента,
        // чтобы белорусская ВАТС (А1/МТС/Белтелеком) не отклоняла перевод с 403 Forbidden (anti-spoofing).
        const isExternalForward = /^\+?\d{7,}$/.test(String(forwardingNumber).replace(/[\s()-]+/g, ''));
        const transferCallerId = isExternalForward
          ? (lineCallerId || destination || callerNumber)
          : (callerNumber || lineCallerId);
        const managerCall = VoxEngine.callSIP(forwardingNumber, {
          regId: sipRegIdNumeric,
          callerid: transferCallerId,
        });

        const returnToAiOnTransferFailure = (failReason) => {
          if (transferResolved) return;
          transferResolved = true;
          isTransferring = false;
          if (transferTimeoutTimer) {
            clearTimeout(transferTimeoutTimer);
            transferTimeoutTimer = null;
          }
          try {
            managerCall.hangup();
          } catch (_) {}
          Logger.write('[Voxi] Manager transfer failed (' + failReason + '), returning caller to AI');

          if (realtimeClient) {
            try {
              incomingCall.sendMediaTo(realtimeClient);
              realtimeClient.sendMediaTo(incomingCall);
              realtimeClient.conversationItemCreate({
                item: {
                  type: 'function_call_output',
                  call_id: fnCallId,
                  output: JSON.stringify({
                    result:
                      'Менеджер сейчас занят и не ответил в течение 20 секунд. Вежливо извинись перед клиентом, скажи что все сотрудники заняты, и предложи зафиксировать его имя, суть вопроса и удобное время для скорого перезвона.',
                  }),
                },
              });
              realtimeClient.responseCreate({});
            } catch (err) {
              Logger.write('[Voxi] Failed to resume AI after transfer failure: ' + err);
              cleanupAndTerminate();
            }
          } else {
            cleanupAndTerminate();
          }
        };

        // 20-секундный таймаут ожидания ответа менеджера
        transferTimeoutTimer = setTimeout(() => {
          returnToAiOnTransferFailure('timeout_20s');
        }, 20000);

        managerCall.addEventListener(CallEvents.Connected, () => {
          if (transferResolved) return;
          transferResolved = true;
          if (transferTimeoutTimer) {
            clearTimeout(transferTimeoutTimer);
            transferTimeoutTimer = null;
          }
          endedReason = 'assistant-forwarded-call';
          // Фиксируем окончание работы ИИ в момент соединения с живым менеджером,
          // чтобы разговор с сотрудником компании НЕ тарифицировался и НЕ обрывался по 5-минутному лимиту ИИ
          aiEndedAtMs = Date.now();
          if (farewellTimer) {
            clearTimeout(farewellTimer);
            farewellTimer = null;
          }
          if (maxDurationTimer) {
            clearTimeout(maxDurationTimer);
            maxDurationTimer = null;
          }
          if (realtimeClient) {
            try {
              realtimeClient.close();
            } catch (_) {}
            realtimeClient = null;
          }
          VoxEngine.sendMediaBetween(incomingCall, managerCall);
        });

        managerCall.addEventListener(CallEvents.Failed, () => {
          returnToAiOnTransferFailure('sip_failed');
        });
        managerCall.addEventListener(CallEvents.Disconnected, () => {
          if (transferResolved) {
            cleanupAndTerminate();
          } else {
            returnToAiOnTransferFailure('sip_disconnected_before_answer');
          }
        });
        incomingCall.addEventListener(CallEvents.Disconnected, () => {
          try {
            managerCall.hangup();
          } catch (_) {}
          cleanupAndTerminate();
        });
        return;
      }

      if (fnName === 'book_appointment') {
        capturedFromTools.clientName = args.clientName || capturedFromTools.clientName;
        capturedFromTools.preferredDate = args.date || capturedFromTools.preferredDate;
        capturedFromTools.preferredTime = args.time || capturedFromTools.preferredTime;
        capturedFromTools.service = args.service || capturedFromTools.service;
      }

      const toolResp = await postWebhook(
        {
          type: 'tool-calls',
          callId: callId,
          userId: userId,
          callerNumber: callerNumber,
          toolCallList: [
            {
              id: fnCallId,
              function: { name: fnName, arguments: args },
            },
          ],
        },
        5
      );

      const resultText =
        (toolResp &&
          toolResp.results &&
          toolResp.results[0] &&
          toolResp.results[0].result) ||
        'Запрос обработан';

      if (realtimeClient) {
        realtimeClient.conversationItemCreate({
          item: {
            type: 'function_call_output',
            call_id: fnCallId,
            output: JSON.stringify({ result: resultText }),
          },
        });
        realtimeClient.responseCreate({});
      }
    });

    // Мгновенно запускаем обязательное приветствие по Закону РБ № 99-З
    if (cfg.firstMessage) {
      realtimeClient.responseCreate({
        response: {
          instructions: 'Произнеси дословно приветствие в начале звонка: ' + cfg.firstMessage,
        },
      });
    }

    // Вежливое голосовое предупреждение за 15 секунд до 5-минутного потолка (согласно п. 3 Оферты)
    if (maxDurationSec > 25 && endCallMessage) {
      farewellTimer = setTimeout(() => {
        if (!isTransferring && realtimeClient) {
          try {
            realtimeClient.responseCreate({
              response: {
                instructions: 'Вежливо заверши разговор, произнеся дословно: ' + endCallMessage,
              },
            });
          } catch (_) {}
        }
      }, (maxDurationSec - 15) * 1000);
    }

    // Жёсткий потолок длительности (5 минут)
    maxDurationTimer = setTimeout(() => {
      endedReason = 'max-duration-exceeded';
      incomingCall.hangup();
    }, maxDurationSec * 1000);
  } catch (err) {
    Logger.write('[Voxi] Yandex Realtime init error: ' + err);
    endedReason = 'realtime-init-error';
    incomingCall.hangup();
  }
});
