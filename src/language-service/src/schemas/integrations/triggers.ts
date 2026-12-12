/**
 * Automation and script triggers
 */

import {
  Data,
  Entities,
  InputNumberEntity,
  Template,
  TimePeriod,
  ZoneEntity,
  DeviceTrackerEntities,
  PersonEntities,
  ZoneEntities,
  InputDatetimeEntity,
  NumberEntity,
  SensorEntity,
  CalendarEntity,
  LegacySyntax,
  IntegrationTriggerOrCondition,
  Target,
} from "../types";

import { WebOSTvTrigger } from "./core/webostv";
import { KnxTelegramTrigger } from "./core/knx";
import type { Weekday } from "./conditions";

interface TriggerMetadata {
  /**
   * Note displayed in the Home Assistant automation editor.
   * https://www.home-assistant.io/docs/automation/editor/#adding-notes-to-an-automation
   */
  note?: string;
}

export type Trigger =
  | CalendarTrigger
  | IntegrationTrigger
  | ConversationTrigger
  | DeviceTrigger
  | EventTrigger
  | GeolocationTrigger
  | HomeAssistantTrigger
  | KnxTelegramTrigger
  | MqttTrigger
  | NumericStateTrigger
  | PersistentNotificationTrigger
  | StateTrigger
  | SunTrigger
  | TagTrigger
  | TemplateTrigger
  | TimeTrigger
  | TimePatternTrigger
  | WebhookTrigger
  | WebOSTvTrigger
  | ZoneTrigger;

type EventType =
  | "automation_reloaded"
  | "automation_triggered"
  | "call_service"
  | "component_loaded"
  | "deconz_event"
  | "homeassistant_started"
  | "homeassistant_stop"
  | "logbook_entry"
  | "platform_discovered"
  | "scene_reloaded"
  | "service_executed"
  | "service_registered"
  | "service_removed"
  | "state_changed"
  | "tag_scanned"
  | "themes_updates"
  | "time_changed"
  | "user_added"
  | "user_removed"
  | "zha_event";

type AllowedMethods = "POST" | "PUT" | "GET" | "HEAD";
type PersistentNotificationUpdateType = "added" | "updated" | "removed";

/**
 * A trigger an integration provides, such as climate.hvac_mode_changed or calendar.event_started.
 * They select what to watch with target, and take their settings from options.
 * Source: https://github.com/home-assistant/core/blob/dev/homeassistant/helpers/trigger/models.py
 */
interface IntegrationTrigger extends TriggerMetadata {
  /**
   * Alias for the trigger.
   */
  alias?: string;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean | Template;

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#trigger-id
   */
  id?: string;

  /**
   * The integration and name of the trigger, for example climate.hvac_mode_changed.
   */
  trigger: IntegrationTriggerOrCondition;

  /**
   * The entities, devices, areas, floors or labels the trigger watches.
   */
  target?: Target;

  /**
   * Settings for this trigger. Which options exist depends on the trigger.
   */
  options?: Data;

  /**
   * Define variables that will be available in the conditions and action sections.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}

interface CalendarTrigger extends TriggerMetadata {
  /**
   * Alias for the calendar trigger.
   */
  alias?: string;

  /**
   * Calendar trigger fires when a Calendar event starts or ends.
   * https://www.home-assistant.io/docs/automation/trigger/#calendar-trigger
   */
  trigger?: "calendar";

  /**
   * Legacy syntax, use "trigger: calendar" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * Trigger on start or end of the calendar event.
   * https://www.home-assistant.io/docs/automation/trigger/#calendar-trigger
   */
  event?: "start" | "end";

  /**
   * The entity ID to monitor the calendar events for.
   * https://www.home-assistant.io/docs/automation/trigger/#calendar-trigger
   */
  entity_id: CalendarEntity;

  /**
   * Optional time offset to fire a set time before or after event start/end.
   * https://www.home-assistant.io/docs/automation/trigger/#calendar-trigger
   */
  offset?: TimePeriod;

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#calendar-trigger
   */
  id?: string;

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}

interface ConversationTrigger extends TriggerMetadata {
  /**
   * Alias for the conversation pattern trigger.
   */
  alias?: string;

  /**
   * With the sentence trigger, you can match a sentence from a voice assistant.
   * https://www.home-assistant.io/docs/automation/trigger/#sentence-trigger
   */
  trigger?: "conversation";

  /**
   * Legacy syntax, use "trigger: conversation" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * A sentence or a list of sentences for this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#sentence-trigger
   */
  command: string | string[];

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#sentence-trigger
   */
  id?: string;

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}

/**
 * @TJS-additionalProperties true
 */
interface DeviceTrigger extends TriggerMetadata {
  /**
   * Alias for the device trigger.
   */
  alias?: string;

  /**
   * Device triggers encompass a set of events that are defined by an integration.
   * In contrast to state triggers, device triggers are tied to a device and not necessarily an entity. To use a device trigger, set up an automation through the browser frontend.
   * https://www.home-assistant.io/docs/automation/trigger/#device-triggers
   */
  trigger?: "device";

  /**
   * Legacy syntax, use "trigger: device" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * The internal ID of the device to trigger on
   * https://www.home-assistant.io/docs/automation/trigger/#device-triggers
   */
  device_id: string;

  /**
   * The integration domain this device trigger is provided by.
   * https://www.home-assistant.io/docs/automation/trigger/#device-triggers
   */
  domain: string;

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#device-triggers
   */
  id?: string;

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}

interface EventTrigger extends TriggerMetadata {
  /**
   * Alias for the event trigger.
   */
  alias?: string;

  /**
   * Fires when an event is being received. Events are the raw building blocks of Home Assistant. You can match events on just the event name or also require specific event data to be present.
   * https://www.home-assistant.io/docs/automation/trigger/#event-trigger
   */
  trigger?: "event";

  /**
   * Legacy syntax, use "trigger: event" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * Additional event context that has to match before triggering.
   * https://www.home-assistant.io/docs/automation/trigger/#event-trigger
   */
  context?: Data;

  /**
   * Additional event data that has to match before triggering.
   * https://www.home-assistant.io/docs/automation/trigger/#event-trigger
   */
  event_data?: Data;

  /**
   * The name of the event to listen for.
   * https://www.home-assistant.io/docs/automation/trigger/#event-trigger
   */
  event_type: EventType | EventType[] | string | string[];

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#event-trigger
   */
  id?: string;

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}

interface GeolocationTrigger extends TriggerMetadata {
  /**
   * Alias for the geolocation trigger.
   */
  alias?: string;

  /**
   * Geolocation trigger fires when an entity is appearing in or disappearing from a zone.
   * https://www.home-assistant.io/docs/automation/trigger/#geolocation-trigger
   */
  trigger?: "geo_location";

  /**
   * Legacy syntax, use "trigger: geo_location" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * Trigger when the entity leaves or enters the zone defined.
   * https://www.home-assistant.io/docs/automation/trigger/#geolocation-trigger
   */
  event: "enter" | "leave";

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#geolocation-trigger
   */
  id?: string;

  /**
   * The source is directly linked to one of the Geolocation platforms.
   * https://www.home-assistant.io/docs/automation/trigger/#geolocation-trigger
   */
  source: string;

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;

  /**
   * The zone to trigger on when a entity is appearing in or disappearing from.
   * https://www.home-assistant.io/docs/automation/trigger/#geolocation-trigger
   */
  zone: ZoneEntity;
}

interface HomeAssistantTrigger extends TriggerMetadata {
  /**
   * Alias for the home assistant trigger.
   */
  alias?: string;

  /**
   * This trigger fires when Home Assistant has started up or going to shut down.
   * https://www.home-assistant.io/docs/automation/trigger/#home-assistant-trigger
   */
  trigger?: "homeassistant";

  /**
   * Legacy syntax, use "trigger: homeassistant" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * Specified the event to listen to: Either the Home Assistant start or shutdown event.
   * https://www.home-assistant.io/docs/automation/trigger/#home-assistant-trigger
   */
  event: "start" | "shutdown";

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#home-assistant-trigger
   */
  id?: string;

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}

interface MqttTrigger extends TriggerMetadata {
  /**
   * Alias for the mqtt trigger.
   */
  alias?: string;

  /**
   * Fires when a specific message is received on given MQTT topic
   * https://www.home-assistant.io/docs/automation/trigger/#mqtt-trigger
   */
  trigger?: "mqtt";

  /**
   * Legacy syntax, use "trigger: mqtt" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * The default payload encoding is ‘utf-8’.
   * For images and other byte payloads use encoding: '' to disable payload decoding completely.
   * https://www.home-assistant.io/docs/automation/trigger/#mqtt-trigger
   */
  encoding?: string;

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#mqtt-trigger
   */
  id?: string;

  /**
   * The payload to match on before triggering.
   * https://www.home-assistant.io/docs/automation/trigger/#mqtt-trigger
   */
  payload?: string;

  /**
   * The matching QoS level of the state topic. Default is 0.
   * https://www.home-assistant.io/docs/automation/trigger/#mqtt-trigger
   *
   * @TJS-type integer
   * @minimum 0
   * @maximum 2
   */
  qos?: number;

  /**
   * The MQTT topic to subscribe and listen to.
   * https://www.home-assistant.io/docs/automation/trigger/#mqtt-trigger
   */
  topic: string;

  /**
   * Value template allows, for example, picking out a JSON key from the incoming MQTT message.
   * https://www.home-assistant.io/docs/automation/trigger/#mqtt-trigger
   */
  value_template?: Template;

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}

interface NumericStateTrigger extends TriggerMetadata {
  /**
   * Alias for the numeric state trigger.
   */
  alias?: string;

  /**
   * Fires when numeric value of an entity’s state crosses a given threshold.
   * https://www.home-assistant.io/docs/automation/trigger/#numeric-state-trigger
   */
  trigger?: "numeric_state";

  /**
   * Legacy syntax, use "trigger: numeric_state" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * The entity ID or list of entity IDs to monitor the numeric state for.
   * https://www.home-assistant.io/docs/automation/trigger/#numeric-state-trigger
   */
  entity_id: Entities;

  /**
   * Fire this trigger if the numeric state of the monitored entity (or entities) is changing from above to below the given threshold.
   * https://www.home-assistant.io/docs/automation/trigger/#numeric-state-trigger
   */
  below?: number | InputNumberEntity | NumberEntity | SensorEntity;

  /**
   * Fire this trigger if the numeric state of the monitored entity (or entities) is changing from below to above the given threshold.
   * https://www.home-assistant.io/docs/automation/trigger/#numeric-state-trigger
   */
  above?: number | InputNumberEntity | NumberEntity | SensorEntity;

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#numeric-state-trigger
   */
  id?: string;

  /**
   * An optional value template to use as the numeric state value.
   * https://www.home-assistant.io/docs/automation/trigger/#numeric-state-trigger
   */
  value_template?: Template;

  /**
   * The amount of time this threshold must be held until this trigger fires.
   * https://www.home-assistant.io/docs/automation/trigger/#numeric-state-trigger
   */
  for?: TimePeriod | Template;

  /**
   * Use the value of a specific entity attribute to trigger on, instead of the entity state.
   * https://www.home-assistant.io/docs/automation/trigger/#numeric-state-trigger
   */
  attribute?: string;

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}

interface PersistentNotificationTrigger extends TriggerMetadata {
  /**
   * Alias for the persistent notification trigger.
   */
  alias?: string;

  /**
   * Persistent notification triggers are fired when a persistent_notification is added or removed that matches the configuration options.
   * https://www.home-assistant.io/docs/automation/trigger/#persistent-notification-trigger
   */
  trigger?: "persistent_notification";

  /**
   * Legacy syntax, use "trigger: persistent_notification" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#persistent-notification-trigger
   */
  id?: string;

  /**
   * Define the type of persistent notification to trigger on.
   * https://www.home-assistant.io/docs/automation/trigger/#persistent-notification-trigger
   */
  update_type?: PersistentNotificationUpdateType[];

  /**
   * The notification ID to trigger on.
   * https://www.home-assistant.io/docs/automation/trigger/#persistent-notification-trigger
   */
  notification_id?: string;
}

interface StateTrigger extends TriggerMetadata {
  /**
   * Alias for the state trigger.
   */
  alias?: string;

  /**
   * This trigger fires when the state of any of given entities changes.
   * https://www.home-assistant.io/docs/automation/trigger/#state-trigger
   */
  trigger?: "state";

  /**
   * Legacy syntax, use "trigger: state" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * The entity ID or list of entity IDs to monitor the state for.
   * https://www.home-assistant.io/docs/automation/trigger/#state-trigger
   */
  entity_id: Entities;

  /**
   * The amount of time the entity or entities state must be held until this trigger fires.
   * https://www.home-assistant.io/docs/automation/trigger/#state-trigger
   */
  for?: TimePeriod | Template;

  /**
   * The state the entity or entities had before changing to its new state.
   * https://www.home-assistant.io/docs/automation/trigger/#state-trigger
   */
  from?: any | any[];

  /**
   * The state the entity or entities NOT had before changing to its new state.
   * https://www.home-assistant.io/docs/automation/trigger/#state-trigger
   */
  not_from?: any | any[];

  /**
   * The state the entity or entities have changed to.
   * https://www.home-assistant.io/docs/automation/trigger/#state-trigger
   */
  to?: any | any[];

  /**
   * The state the entity or entities did NOT changed to.
   * https://www.home-assistant.io/docs/automation/trigger/#state-trigger
   */
  not_to?: any | any[];

  /**
   * Use the value of a specific entity attribute to trigger on, instead of the entity state.
   * https://www.home-assistant.io/docs/automation/trigger/#state-trigger
   */
  attribute?: string;

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#state-trigger
   */
  id?: string;

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}

interface SunTrigger extends TriggerMetadata {
  /**
   * Alias for the sun trigger.
   */
  alias?: string;

  /**
   * This trigger fires when the sun is setting or rising.
   * https://www.home-assistant.io/docs/automation/trigger/#sun-trigger
   */
  trigger?: "sun";

  /**
   * Legacy syntax, use "trigger: device" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * The event to fire on, either on sunset or sunrise.
   * https://www.home-assistant.io/docs/automation/trigger/#sun-trigger
   */
  event: "sunset" | "sunrise";

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#sun-trigger
   */
  id?: string;

  /**
   * Optional offset from the sunrise or sunset. For example "-00:45:00" will trigger 45 minutes before sunrise or sunset.
   * https://www.home-assistant.io/docs/automation/trigger/#sun-trigger
   */
  offset?: TimePeriod;

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}

interface TemplateTrigger extends TriggerMetadata {
  /**
   * Alias for the template trigger.
   */
  alias?: string;

  /**
   * Template triggers work by evaluating a template on every state change for all of the recognized entities. The trigger will fire if the state change caused the template to render ‘true’.
   * https://www.home-assistant.io/docs/automation/trigger/#template-trigger
   */
  trigger?: "template";

  /**
   * Legacy syntax, use "trigger: template" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#template-trigger
   */
  id?: string;

  /**
   * The template to render for this trigger. The event will fire is the result is true.
   * https://www.home-assistant.io/docs/automation/trigger/#template-trigger
   */
  value_template: Template;

  /**
   * The amount of time the template must be resulting in true until this trigger fires.
   * https://www.home-assistant.io/docs/automation/trigger/#template-trigger
   */
  for?: TimePeriod | Template;

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}

interface TimeTriggerEntityOffset {
  /**
   * The input_datetime or sensor entity to trigger on.
   * https://www.home-assistant.io/docs/automation/trigger/#sensors-of-datetime-device-class-with-offsets
   */
  entity_id: InputDatetimeEntity | SensorEntity;

  /**
   * Optional offset from the entity's time, for example "-00:10:00" for 10 minutes before.
   * https://www.home-assistant.io/docs/automation/trigger/#sensors-of-datetime-device-class-with-offsets
   */
  offset?: TimePeriod;
}

// The string forms are checked by the patterns on TimeTrigger.at: a time of day, one
// input_datetime or sensor entity, or a template
type TimeTriggerAt = string | TimeTriggerEntityOffset;

interface TimeTrigger extends TriggerMetadata {
  /**
   * Alias for the time trigger.
   */
  alias?: string;

  /**
   * The time trigger is configured to fire once at a specific point in time each day.
   * https://www.home-assistant.io/docs/automation/trigger/#time-trigger
   */
  trigger?: "time";

  /**
   * Legacy syntax, use "trigger: time" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * When to trigger: a time of day ("13:30" or "13:30:00"), an input_datetime or sensor entity, an entity with an offset, or a limited template. Or a list mixing any of these.
   * https://www.home-assistant.io/docs/automation/trigger/#time-trigger
   *
   * @TJS-pattern ^((input_datetime|sensor)\.(?!_)[\da-z_]+(?<!_)|(?:[01]?\d|2[0123]):(?:[012345]\d)(:(?:[012345]\d))?|\s*\{[{%#][\s\S]*)$
   * @items.pattern ^((input_datetime|sensor)\.(?!_)[\da-z_]+(?<!_)|(?:[01]?\d|2[0123]):(?:[012345]\d)(:(?:[012345]\d))?|\s*\{[{%#][\s\S]*)$
   */
  at: TimeTriggerAt | TimeTriggerAt[];

  /**
   * Optional days of the week on which the time trigger may fire.
   * https://www.home-assistant.io/docs/automation/trigger/#time-trigger
   */
  weekday?: Weekday | Weekday[];

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#time-trigger
   */
  id?: string;

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}

interface TimePatternTrigger extends TriggerMetadata {
  /**
   * Alias for the time pattern trigger.
   */
  alias?: string;

  /**
   * With the time pattern trigger, you can match if the hour, minute or second of the current time matches a specific value.
   * https://www.home-assistant.io/docs/automation/trigger/#time-pattern-trigger
   */
  trigger?: "time_pattern";

  /**
   * Legacy syntax, use "trigger: time_pattern" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#time-pattern-trigger
   */
  id?: string;

  /**
   * The hour or hours to trigger on.
   * You can prefix the value with a / to match whenever the value is divisible by that number. You can specify * to match any value.
   * https://www.home-assistant.io/docs/automation/trigger/#time-pattern-trigger
   */
  hours?: string;

  /**
   * The minute or minutes to trigger on.
   * You can prefix the value with a / to match whenever the value is divisible by that number. You can specify * to match any value.
   * https://www.home-assistant.io/docs/automation/trigger/#time-pattern-trigger
   */
  minutes?: string | number;

  /**
   * The second or seconds to trigger on.
   * You can prefix the value with a / to match whenever the value is divisible by that number. You can specify * to match any value.
   * https://www.home-assistant.io/docs/automation/trigger/#time-pattern-trigger
   */
  seconds?: string | number;

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}

interface WebhookTrigger extends TriggerMetadata {
  /**
   * Alias for the webhook trigger.
   */
  alias?: string;

  /**
   * Webhook trigger fires when a web request is made to the webhook endpoint.
   * https://www.home-assistant.io/docs/automation/trigger/#webhook-trigger
   */
  trigger?: "webhook";

  /**
   * Legacy syntax, use "trigger: webhook" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#webhook-trigger
   */
  id?: string;

  /**
   * The webhook ID to use, defines the endpoint: /api/webhook/<webhook_id>
   * https://www.home-assistant.io/docs/automation/trigger/#webhook-trigger
   */
  webhook_id: string;

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;

  /**
   * Controls to only allow local requests to trigger the webhook.
   * https://www.home-assistant.io/docs/automation/trigger/#webhook-trigger
   */
  local_only?: boolean;

  /**
   * Controls to only allow requests with a valid API password to trigger the webhook.
   * https://www.home-assistant.io/docs/automation/trigger/#webhook-trigger
   */
  allowed_methods: AllowedMethods[];
}

interface ZoneTrigger extends TriggerMetadata {
  /**
   * Alias for the zone trigger.
   */
  alias?: string;

  /**
   * Zone trigger fires when an entity is entering or leaving the zone. For zone automation to work, you need to have setup a device tracker platform that supports reporting GPS coordinates.
   * https://www.home-assistant.io/docs/automation/trigger/#zone-trigger
   */
  trigger?: "zone";

  /**
   * Legacy syntax, use "trigger: zone" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger/#zone-trigger
   */
  id?: string;

  /**
   * The entity ID(s) of the device tracker(s) to monitor on a given zone.
   * https://www.home-assistant.io/docs/automation/trigger/#zone-trigger
   *
   * @TJS-pattern ^(device_tracker|person)\.(?!_)[\da-z_]+(?<!_)\s?(?:,\s?(device_tracker|person)\.(?!_)[\da-z_]+(?<!_))*$
   * @items.pattern ^(device_tracker|person)\.(?!_)[\da-z_]+(?<!_)$
   */
  entity_id: DeviceTrackerEntities | PersonEntities;

  /**
   * The zone(s) to monitor for the given device tracker(s).
   * https://www.home-assistant.io/docs/automation/trigger/#zone-trigger
   */
  zone: ZoneEntities;

  /**
   * Trigger when the entity leaves or enters the zone(s) defined.
   * https://www.home-assistant.io/docs/automation/trigger/#zone-trigger
   */
  event: "enter" | "leave";

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}

interface TagTrigger extends TriggerMetadata {
  /**
   * Alias for the tag trigger.
   */
  alias?: string;

  /**
   * This trigger fired when a tag is scanned.
   * https://www.home-assistant.io/docs/automation/trigger#tag-trigger
   */
  trigger?: "tag";

  /**
   * Legacy syntax, use "trigger: tag" instead.
   */
  platform?: LegacySyntax;

  /**
   * Every individual trigger in an automation can be disabled, without removing it.
   * https://www.home-assistant.io/docs/automation/trigger/#disabling-a-trigger
   */
  enabled?: boolean;

  /**
   * An personal identifier for this trigger, that is passed into the trigger
   * variables when the automation triggers using this trigger.
   * https://www.home-assistant.io/docs/automation/trigger#tag-trigger
   */
  id?: string;

  /**
   * Identifier of the tag. Use this to decide what to do.
   * https://www.home-assistant.io/docs/automation/trigger#tag-trigger
   */
  tag_id: string | string[];

  /**
   * Device registry identifier of the device that scanned the tag. Use this to decide where to do it.
   * https://www.home-assistant.io/docs/automation/trigger#tag-trigger
   */
  device_id?: string | string[];

  /**
   * This allows you to define variables that will be set when the trigger fires.
   * These can be used in the automation actions or conditions. Templates
   * can be used in these variables.
   * https://www.home-assistant.io/docs/automation/trigger#trigger-variables
   */
  variables?: Data;
}
