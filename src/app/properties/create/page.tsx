import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import CustomFormField, { FormFieldType } from '@/components/CustomFormField';
import { toast } from 'react-toastify';
import { useRouter } from 'next/navigation';

interface PropertyFormValues {
  title: string;
  description: string;
  price: number;
  photo: string;
  bedrooms: number;
  bathrooms: number;
  guests?: number;
  country: string;
}

const PropertyCreatePage = () => {
  const form = useForm<PropertyFormValues>({
    defaultValues: {
      title: '',
      description: '',
      price: 0,
      photo: '',
      bedrooms: 1,
      bathrooms: 1,
      guests: 1,
      country: '',
    },
  });
  const { handleSubmit, control, formState: { errors, isSubmitting } } = form;
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const onSubmit = async (data: PropertyFormValues) => {
    setLoading(true);
    try {
      const res = await fetch('/api/properties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error('Failed to create property');
      toast.success('Property created successfully!');
      router.push('/properties');
    } catch (error) {
      toast.error('Error creating property');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto p-8">
      <h1 className="text-2xl font-bold mb-6">Create Property</h1>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <CustomFormField
          control={control}
          name="title"
          label="Title"
          placeholder="Property title"
          fieldType={FormFieldType.INPUT}
        />
        <CustomFormField
          control={control}
          name="description"
          label="Description"
          placeholder="Property description"
          fieldType={FormFieldType.TEXTAREA}
        />
        <CustomFormField
          control={control}
          name="price"
          label="Price"
          placeholder="Property price"
          fieldType={FormFieldType.INPUT}
        />
        <CustomFormField
          control={control}
          name="photo"
          label="Photo URL"
          placeholder="Image URL"
          fieldType={FormFieldType.INPUT}
        />
        <CustomFormField
          control={control}
          name="bedrooms"
          label="Bedrooms"
          placeholder="Number of bedrooms"
          fieldType={FormFieldType.INPUT}
        />
        <CustomFormField
          control={control}
          name="bathrooms"
          label="Bathrooms"
          placeholder="Number of bathrooms"
          fieldType={FormFieldType.INPUT}
        />
        <CustomFormField
          control={control}
          name="guests"
          label="Guests"
          placeholder="Number of guests"
          fieldType={FormFieldType.INPUT}
        />
        <CustomFormField
          control={control}
          name="country"
          label="Country"
          placeholder="Country"
          fieldType={FormFieldType.INPUT}
        />
        <button
          type="submit"
          disabled={loading || isSubmitting}
          className="w-full bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 disabled:opacity-50"
        >
          {loading ? 'Creating...' : 'Create Property'}
        </button>
      </form>
    </div>
  );
};

export default PropertyCreatePage; 